"""The policy search test run, with a fake model. It needs the database."""

import json

from test_policy_search import Fake

from app.db import connect, migrate
from app.llm import Gateway
from eval import search


class CitesEverything(Fake):
    """Calls every question answered, citing all the clauses it was shown."""

    def generate(self, model, instructions, content, schema):
        ids = [c["id"] for c in json.loads(content)["clauses"]]
        return json.dumps({"supported": True, "answer": "Yes.", "clause_ids": ids}), 1


def test_there_are_twenty_questions_and_five_have_no_answer():
    assert len(search.QUESTIONS) == 20
    assert sum(expected is None for _, expected in search.QUESTIONS) == 5


def test_answers_and_refusals_are_counted_apart(database_url, tmp_path):
    gateway = Gateway(CitesEverything(), "fake", embedding_model="fake-embed", sleep=lambda s: None)
    questions = [search.QUESTIONS[1], search.QUESTIONS[-1]]  # one of each
    with connect() as conn:
        migrate(conn)
        report = search.run(questions, tmp_path, conn, gateway, say=lambda t: None)
    # The fake answers everything, so the question with no answer is a miss.
    assert report["answered"] == {"count": 1, "total": 1}
    assert report["refused"] == {"count": 0, "total": 1}
    assert [f["item"] for f in report["failures"]] == [search.QUESTIONS[-1][0]]
    assert "Correctly not answered: 0 of 1" in search.summary(report)
