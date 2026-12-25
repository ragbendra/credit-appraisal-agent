import pytest
from fake_model import FakeProvider, fake_gateway
from pydantic import BaseModel

from app.llm import Gateway, ModelError, Transient


class Answer(BaseModel):
    word: str


def replies(*items):
    queue = list(items)
    return lambda content: queue.pop(0)


def ask(gateway, **options):
    return gateway.ask("task", "instructions", "content", Answer, **options)


def test_a_repeated_question_is_answered_from_cache(tmp_path):
    first = fake_gateway(replies({"word": "a"}), cache_dir=tmp_path)
    assert ask(first).word == ask(first).word == "a"
    second = fake_gateway(replies(), cache_dir=tmp_path)
    assert ask(second).word == "a"
    assert second.calls[0]["cached"]


def test_use_cache_false_asks_again():
    gateway = fake_gateway(replies({"word": "a"}, {"word": "b"}))
    ask(gateway)
    assert ask(gateway, use_cache=False).word == "b"


@pytest.mark.parametrize("bad", [Transient("429"), "not json", {"other": 1}])
def test_retries_busy_service_and_wrong_format(bad):
    gateway = fake_gateway(replies(bad, {"word": "ok"}))
    assert ask(gateway).word == "ok"
    assert [c["ok"] for c in gateway.calls] == [False, True]


def test_gives_up_with_an_error():
    with pytest.raises(ModelError):
        ask(fake_gateway(lambda content: "nonsense"))


def test_a_permanent_failure_is_not_retried():
    gateway = fake_gateway(replies(PermissionError("bad key")))
    with pytest.raises(ModelError):
        ask(gateway)
    assert len(gateway.calls) == 1


def test_waits_between_calls():
    waits = []
    gateway = Gateway(
        FakeProvider(replies({"word": "a"}, {"word": "b"})),
        "m",
        requests_per_minute=10,
        sleep=waits.append,
        clock=lambda: 100.0,
    )
    ask(gateway)
    ask(gateway, use_cache=False)
    assert waits == [6.0]


def test_missing_settings_is_an_error(monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    with pytest.raises(ModelError):
        Gateway.from_env()


@pytest.mark.parametrize(
    "failure, expected", [("busy", Transient), ("network", Transient), ("bad key", Exception)]
)
def test_gemini_errors_are_sorted_into_retry_or_fail(failure, expected):
    import httpx2
    from google.genai import errors

    from app.llm import GeminiProvider

    error = {
        "busy": errors.APIError(429, {"error": {"message": "slow down"}}),
        "network": httpx2.ConnectError("offline"),
        "bad key": errors.APIError(401, {"error": {"message": "no"}}),
    }[failure]

    class Models:
        def generate_content(self, **request):
            raise error

    provider = GeminiProvider("not-a-real-key")
    provider.client = type("Client", (), {"models": Models()})()
    with pytest.raises(expected) as raised:
        provider.generate("m", "i", "c", {})
    assert isinstance(raised.value, Transient) == (expected is Transient)
