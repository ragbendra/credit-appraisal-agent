"""The pipeline of PRD section 5, with its three pauses.

documents -> read -> sort -> assess -> verify -> memo -> decide -> lock

The case data lives in the database; the graph state holds only the case id. So a
node can run again after a crash and give the same rows. A pause node looks at the
database each time, and pauses again if the officer has not finished.
A change made at the decision pause sends the graph back to write the memo again.
"""

import tempfile
from pathlib import Path
from typing import TypedDict

from langgraph.graph import END, START, StateGraph
from langgraph.types import interrupt

from app import memo as memos
from app.db import store
from app.extract.values import ESCALATED
from app.memo_facts import Case
from app.reading import REQUIRED, read_case
from app.transactions import from_values, sort_transactions


class State(TypedDict):
    case_id: int


def build_graph(conn, gateway_factory, checkpointer):
    """gateway_factory is called only when a model is needed."""

    def missing_documents(case_id):
        kinds = conn.execute("SELECT kind FROM documents WHERE case_id = %s", [case_id])
        found = {r["kind"] for r in kinds}
        return [k for k in REQUIRED if k not in found]

    def waiting_to_verify(case_id):
        """Doubtful values are left and the officer has not decided the case anyway."""
        if store.get_case(conn, case_id)["decision"]:
            return False
        return any(v.status == ESCALATED for v in store.load_values(conn, case_id).values())

    def waiting_to_decide(case_id):
        return not store.get_case(conn, case_id)["decision"]

    def memo_missing(case_id):
        current = store.current_memo(conn, case_id)
        return bool(current) and current["memo"] is None

    def pause(case_id, step):
        store.set_step(conn, case_id, step)  # committed before the graph stops
        interrupt({"waiting_for": step})

    def documents(state):
        case_id = state["case_id"]
        if missing := missing_documents(case_id):
            with conn.transaction():
                store.bump(conn, case_id, status="draft")
                store.audit(conn, case_id, "waiting for documents", missing=missing)
            pause(case_id, "documents")
        return {}

    def read(state):
        case_id = state["case_id"]
        with conn.transaction():
            store.bump(conn, case_id, status="running", step="reading")
        gateway = gateway_factory()
        with tempfile.TemporaryDirectory() as folder:
            rows = conn.execute(
                "SELECT name, content FROM documents WHERE case_id = %s", [case_id]
            ).fetchall()
            for row in rows:
                (Path(folder) / row["name"]).write_bytes(row["content"])
            try:
                reading = read_case(sorted(Path(folder).iterdir()), gateway)
            finally:
                store.drain_model_calls(conn, case_id, gateway)
        with conn.transaction():
            store.store_reading(conn, case_id, reading)
        return {}

    def sort(state):
        case_id = state["case_id"]
        store.set_step(conn, case_id, "sorting")
        rows = from_values(store.load_values(conn, case_id))[0]
        gateway = gateway_factory()
        try:
            sort_transactions(rows, gateway)
        finally:
            store.drain_model_calls(conn, case_id, gateway)
        with conn.transaction():
            store.save_transactions(conn, case_id, rows)
        return {}

    def assess(state):
        case_id = state["case_id"]
        with conn.transaction():
            case = store.get_case(conn, case_id, lock=True)
            result = store.reassess(conn, case).result
            store.bump(conn, case_id, status="review", step="assessed", error=None)
            store.audit(conn, case_id, "read", result=result)
        return {}

    def verify(state):
        if waiting_to_verify(state["case_id"]):
            pause(state["case_id"], "verify")
        return {}

    def memo(state):
        case_id = state["case_id"]
        if not memo_missing(case_id):
            return {}
        store.set_step(conn, case_id, "memo")
        # One moment's data: a change made while the model writes gets its own memo.
        with conn.transaction():
            current = store.current_memo(conn, case_id)
            case = Case(
                store.get_case(conn, case_id, lock=True)["name"],
                current["result"],
                store.load_values(conn, case_id),
                store.load_transactions(conn, case_id),
            )
        gateways = []

        def gateway():
            gateways.append(gateway_factory())
            return gateways[-1]

        try:
            sections = memos.compose(case, gateway)
        finally:
            if gateways:
                store.drain_model_calls(conn, case_id, gateways[-1])
        with conn.transaction():
            store.save_memo(conn, case_id, current["result_id"], sections)
            store.audit(conn, case_id, "memo written")
        return {}

    def decide(state):
        if waiting_to_decide(state["case_id"]):
            pause(state["case_id"], "decision")
        return {}

    def lock(state):
        with conn.transaction():
            store.set_step(conn, state["case_id"], "closed")
            store.audit(conn, state["case_id"], "locked")
        return {}

    graph = StateGraph(State)
    for node in (documents, read, sort, assess, verify, memo, decide, lock):
        graph.add_node(node.__name__, node)
    graph.add_edge(START, "documents")
    graph.add_conditional_edges(
        "documents",
        lambda s: "documents" if missing_documents(s["case_id"]) else "read",
        ["documents", "read"],
    )
    graph.add_edge("read", "sort")
    graph.add_edge("sort", "assess")
    graph.add_edge("assess", "verify")
    graph.add_conditional_edges(
        "verify",
        lambda s: "verify" if waiting_to_verify(s["case_id"]) else "memo",
        ["verify", "memo"],
    )
    graph.add_edge("memo", "decide")

    def after_decide(state):
        if memo_missing(state["case_id"]):
            return "memo"
        return "decide" if waiting_to_decide(state["case_id"]) else "lock"

    graph.add_conditional_edges("decide", after_decide, ["memo", "decide", "lock"])
    graph.add_edge("lock", END)
    return graph.compile(checkpointer=checkpointer)
