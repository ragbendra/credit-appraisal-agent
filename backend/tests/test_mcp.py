"""The read-only MCP server, called the way a client calls it. Models are fake."""

import asyncio
import os
import sys
from pathlib import Path

import psycopg
import pytest
from api_helpers import post
from mcp import Client, StdioServerParameters
from test_api_case import assessed_case
from test_policy_search import Fake

from app.llm import Gateway, ModelError
from app.mcp_server import build, reading

TOOLS = ["get_case", "get_ratios", "list_cases", "list_flags", "search_policy"]
LISTS = {"list_cases", "list_flags", "search_policy"}


def policy_gateway(fake=None):
    fake = fake or Fake()
    return lambda: Gateway(fake, "fake", embedding_model="fake-embed", sleep=lambda s: None)


def call(tool, server=None, **arguments):
    async def run():
        async with Client(server or build(policy_gateway())) as client:
            return await client.call_tool(tool, arguments)

    return asyncio.run(run())


def answer(tool, server=None, **arguments):
    reply = call(tool, server, **arguments)
    assert not reply.is_error, reply.content[0].text
    data = reply.structured_content
    return data["result"] if tool in LISTS else data


def refusal(tool, server=None, **arguments):
    reply = call(tool, server, **arguments)
    assert reply.is_error
    return reply.content[0].text


def state(url):
    """Everything about cases that a change would show up in."""
    with psycopg.connect(url) as conn:
        return [
            conn.execute(
                f"SELECT md5(string_agg(t::text, '|' ORDER BY t::text)) FROM {t} t"
            ).fetchone()
            for t in ("cases", "case_values", "results", "memos", "audit_events", "jobs")
        ]


def test_there_are_five_tools_and_all_only_read():
    async def run():
        async with Client(build()) as client:
            return (await client.list_tools()).tools

    tools = asyncio.run(run())
    assert sorted(t.name for t in tools) == TOOLS
    assert all(t.annotations.read_only_hint for t in tools)


def test_the_case_tools_say_what_the_api_says(client, database_url, tmp_path):
    url = assessed_case(client, tmp_path, "B04")
    shown = client.get(url).json()
    case_id = shown["id"]
    findings = client.get(f"{url}/findings").json()
    before = state(database_url)

    assert answer("list_cases") == client.get("/cases").json()
    case = answer("get_case", case_id=case_id)
    assert (case["name"], case["result"]) == (shown["name"], shown["result"])
    assert case["reasons"] == shown["reasons"]
    assert [d["name"] for d in case["documents"]] == [d["name"] for d in shown["documents"]]
    assert answer("get_ratios", case_id=case_id) == {
        "result": findings["result"],
        "ratios": findings["ratios"],
    }
    assert findings["flags"] and answer("list_flags", case_id=case_id) == findings["flags"]
    assert state(database_url) == before


def test_a_missing_or_unprocessed_case_is_refused_in_words(client):
    case_id = post(client, "/cases", json={"name": "New"}).json()["id"]
    assert "No such case" in refusal("get_case", case_id=case_id + 1)
    for tool in ("get_ratios", "list_flags"):
        assert "status is draft" in refusal(tool, case_id=case_id)


def test_the_database_refuses_a_write_from_the_case_tools(client):
    with reading() as conn, pytest.raises(psycopg.errors.ReadOnlySqlTransaction):
        conn.execute("INSERT INTO cases (name) VALUES ('x')")


def test_searching_the_policy_returns_clauses_and_logs_the_model_call(client, database_url):
    found = answer("search_policy", query="What current ratio is needed?")
    assert "P2" in [c["id"] for c in found]
    assert all(c["title"] and c["text"] for c in found)
    with psycopg.connect(database_url) as conn:
        assert conn.execute("SELECT count(*) FROM model_calls").fetchone()[0] > 0
    assert "1 character" in refusal("search_policy", query="   ")


def test_a_model_failure_is_reported_without_its_detail(client):
    def broken():
        raise ModelError("key abc123 refused")

    message = refusal("search_policy", build(broken), query="Current ratio?")
    assert "not available" in message and "abc123" not in message


def test_it_runs_as_a_program_over_stdio(client):
    post(client, "/cases", json={"name": "Over stdio"})
    program = StdioServerParameters(
        command=sys.executable,
        args=["-m", "app.mcp_server"],
        cwd=Path(__file__).parents[1],
        env=dict(os.environ),
    )
    assert [c["name"] for c in answer("list_cases", program)] == ["Over stdio"]
