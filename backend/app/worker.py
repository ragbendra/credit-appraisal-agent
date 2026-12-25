"""Runs the queued jobs, one at a time. Start with `python -m app.worker`.

While a job runs, this process holds a database lock on its case. A job marked
running whose lock is free belonged to a worker that died, so it is taken again
and the graph continues from its last checkpoint.
"""

import logging
import tempfile
import threading
import time
from contextlib import contextmanager
from functools import cache
from pathlib import Path

from langgraph.checkpoint.postgres import PostgresSaver
from langgraph.types import Command

from app.db import connect, migrate, store
from app.graph import build_graph
from app.llm import Gateway, ModelError

MAX_ATTEMPTS = 3  # a job that keeps killing its worker must not run for ever
LOCK = 7002  # our own number for case locks
ALIVE = Path(tempfile.gettempdir()) / "worker.alive"
log = logging.getLogger("worker")


@contextmanager
def session(gateway_factory):
    """(connection, graph), with the database ready."""
    with connect() as conn, connect() as checkpoints:
        migrate(conn)
        saver = PostgresSaver(checkpoints)
        saver.setup()
        yield conn, build_graph(conn, gateway_factory, saver)


def claim(conn):
    """The oldest job nobody is working on, locked for us, or None."""
    open_jobs = "SELECT * FROM jobs WHERE status IN ('queued', 'running')"
    for job in conn.execute(f"{open_jobs} ORDER BY id").fetchall():
        key = [LOCK, job["case_id"]]
        if not conn.execute("SELECT pg_try_advisory_lock(%s, %s) AS ok", key).fetchone()["ok"]:
            continue
        # Another worker may have finished it between the two queries.
        current = conn.execute(f"{open_jobs} AND id = %s", [job["id"]]).fetchone()
        if current:
            return current
        unlock(conn, job["case_id"])
    return None


def unlock(conn, case_id):
    conn.execute("SELECT pg_advisory_unlock(%s, %s)", [LOCK, case_id])


def thread_of(conn, graph, job):
    """Which graph run this job continues. A resume job without one has nothing to do."""
    if job["thread"]:
        return job["thread"]
    earlier = conn.execute(
        "SELECT thread FROM jobs WHERE case_id = %s AND kind = 'run' AND thread IS NOT NULL"
        " ORDER BY id DESC LIMIT 1",
        [job["case_id"]],
    ).fetchone()
    if job["kind"] == "resume":
        return earlier["thread"] if earlier else None
    # A new run carries on a graph that was waiting for documents. Otherwise it starts over.
    if earlier and graph.get_state(config(earlier["thread"])).next == ("documents",):
        return earlier["thread"]
    return f"case-{job['case_id']}-job-{job['id']}"


def config(thread):
    return {"configurable": {"thread_id": thread}}


def advance(graph, thread, case_id):
    """Run the graph until it pauses or ends."""
    state = graph.get_state(config(thread))
    if not state.values:
        start = {"case_id": case_id}
    elif state.interrupts:
        start = Command(resume=True)
    elif state.next:
        start = None  # carry on from the last checkpoint
    else:
        return
    # sync: a checkpoint is on disk before the next node starts.
    graph.invoke(start, config(thread), durability="sync")


def finish(conn, job, status, error=None):
    conn.execute(
        "UPDATE jobs SET status = %s, error = %s, updated_at = now() WHERE id = %s",
        [status, error, job["id"]],
    )


def fail(conn, job, message):
    with conn.transaction():
        finish(conn, job, "failed", message)
        # A failed resume leaves the assessed case as it was.
        if job["kind"] == "run":
            store.save_error(conn, job["case_id"], message)


def run_next(conn, graph):
    """Work on one job. False if there was none."""
    job = claim(conn)
    if not job:
        return False
    try:
        if job["attempts"] >= MAX_ATTEMPTS:
            fail(conn, job, f"stopped after {MAX_ATTEMPTS} attempts")
            return True
        thread = thread_of(conn, graph, job)
        conn.execute(
            "UPDATE jobs SET status = 'running', attempts = attempts + 1, thread = %s,"
            " updated_at = now() WHERE id = %s",
            [thread, job["id"]],
        )
        try:
            if thread:
                advance(graph, thread, job["case_id"])
            finish(conn, job, "done")
        except ModelError as error:
            fail(conn, job, str(error))
        except Exception as error:
            log.exception("job %s failed", job["id"])
            fail(conn, job, f"processing failed ({type(error).__name__})")
    finally:
        unlock(conn, job["case_id"])
    return True


def heartbeat():
    """For the health check: the process is alive and can reach the database."""
    while True:
        try:
            with connect() as conn:
                conn.execute("SELECT 1")
            ALIVE.touch()
        except Exception:
            log.warning("database not reachable")
        time.sleep(10)


def main():
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(name)s %(message)s")
    # One gateway for the whole process, so the rate limit holds across cases.
    with session(cache(Gateway.from_env)) as (conn, graph):
        threading.Thread(target=heartbeat, daemon=True).start()
        log.info("waiting for jobs")
        while True:
            if not run_next(conn, graph):
                time.sleep(1)


if __name__ == "__main__":
    main()
