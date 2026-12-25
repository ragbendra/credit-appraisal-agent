"""A stand-in for the model. No test calls a real one."""

import json

from app.llm import Gateway


class FakeProvider:
    def __init__(self, reply):
        self.reply, self.prompts = reply, []

    def generate(self, model, instructions, content, schema):
        self.prompts.append(content)
        answer = self.reply(content)
        if isinstance(answer, Exception):
            raise answer
        return answer if isinstance(answer, str) else json.dumps(answer), 1


def fake_gateway(reply, **options):
    options.setdefault("sleep", lambda seconds: None)
    return Gateway(FakeProvider(reply), "fake-model", **options)
