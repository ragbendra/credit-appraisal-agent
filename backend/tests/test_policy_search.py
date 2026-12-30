"""Policy search and answers, with a fake model."""

import hashlib
import json
import re

import pytest
from api_helpers import post

from app import policy
from app.api.main import app, model
from app.llm import Gateway, ModelError, Transient


class Fake:
    """Embeds a text as the words in it, so nearer words mean a nearer vector."""

    def __init__(self, **reply):
        self.reply = {"supported": True, "answer": "At least 1.25.", "clause_ids": ["P2"]} | reply
        self.embedded, self.asked = [], []

    def embed(self, model, text):
        self.embedded.append(text)
        numbers = [0.0] * 768
        for word in re.findall(r"[a-z]{4,}", text.lower()):
            numbers[int(hashlib.sha256(word.encode()).hexdigest(), 16) % 768] += 1
        return numbers

    def generate(self, model, instructions, content, schema):
        self.asked.append(json.loads(content))
        return json.dumps(self.reply), 1


@pytest.fixture
def use(client):
    def use(fake):
        gateway = lambda: Gateway(fake, "fake", embedding_model="fake-embed")  # noqa: E731
        app.dependency_overrides[model] = lambda: gateway
        return fake

    yield use
    app.dependency_overrides.clear()


def ask(client, question="What current ratio is needed?"):
    return post(client, "/policy/ask", json={"question": question})


def test_one_chunk_for_each_clause_with_its_note():
    found = {d.metadata["id"]: d.page_content for d in policy.chunks()}
    assert list(found) == ["P1", "P2", "P3", "P4", "P5", "P6", "P7", "P8", "G1", "G2", "G3", "G4"]
    assert set(policy.sections("notes.md")) <= set(found)
    assert "at least 1.25" in found["P2"] and "trade payables" in found["P2"]


def test_the_answer_cites_clauses_that_were_found(client, use):
    fake = use(Fake())
    reply = ask(client).json()
    assert reply["supported"] and reply["answer"] == "At least 1.25."
    assert [(c["id"], c["title"]) for c in reply["clauses"]] == [("P2", "Current ratio")]
    given = [c["id"] for c in fake.asked[0]["clauses"]]
    assert "P2" in given and len(given) == policy.FOUND


def test_clauses_are_embedded_once(client, use):
    fake = use(Fake())
    ask(client)
    ask(client, "How many returned payments are allowed?")
    assert len(fake.embedded) == len(policy.chunks()) + 2


@pytest.mark.parametrize(
    "reply",
    [
        {"supported": False},
        {"clause_ids": []},
        {"clause_ids": ["P99"]},
        {"answer": "At least 1.5."},  # a number the clause does not contain
    ],
)
def test_nothing_is_answered_without_support(client, use, reply):
    use(Fake(**reply))
    assert ask(client).json() == {"supported": False, "answer": policy.NOTHING, "clauses": []}


def test_an_empty_or_long_question_is_refused(client, use):
    use(Fake())
    assert ask(client, "  ").status_code == 422
    assert ask(client, "x" * 501).status_code == 422


def test_a_model_failure_is_reported(client, use):
    class Broken(Fake):
        def embed(self, model, text):
            raise ValueError("bad key sk-secret")

    use(Broken())
    reply = ask(client)
    assert reply.status_code == 503 and "secret" not in reply.text


def test_embedding_is_retried_then_given_up():
    class Busy:
        tries = 0

        def embed(self, model, text):
            self.tries += 1
            raise Transient("busy")

    busy = Busy()
    with pytest.raises(ModelError):
        Gateway(busy, "fake", embedding_model="fake-embed", sleep=lambda _: None).embed(["a"])
    assert busy.tries == 3
