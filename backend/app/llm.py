"""The only module that talks to a language model.

It handles caching, rate limits, retries, format validation and logging.
"""

import hashlib
import json
import os
import time
from pathlib import Path

from pydantic import BaseModel, ValidationError

TRANSIENT = {429, 500, 502, 503, 504}
DIMENSIONS = 768  # the size of the policy search column


class ModelError(Exception):
    """The model could not give a usable answer. The case must end in ERROR."""


class Transient(Exception):
    """Worth trying again."""


class GeminiProvider:
    def __init__(self, api_key):
        from google import genai

        self.client = genai.Client(api_key=api_key)

    def generate(self, model, instructions, content, schema):
        import httpx2  # the HTTP library google-genai itself uses
        from google.genai import errors

        try:
            response = self.client.models.generate_content(
                model=model,
                contents=content,
                config={
                    "system_instruction": instructions,
                    "temperature": 0,
                    "response_mime_type": "application/json",
                    "response_json_schema": schema,
                },
            )
        except errors.APIError as error:
            if error.code in TRANSIENT:
                raise Transient(str(error)) from error
            raise
        except httpx2.TransportError as error:
            raise Transient(str(error)) from error
        usage = response.usage_metadata
        return response.text, usage.total_token_count if usage else None

    def embed(self, model, text):
        import httpx2
        from google.genai import errors

        try:
            response = self.client.models.embed_content(
                model=model, contents=text, config={"output_dimensionality": DIMENSIONS}
            )
        except errors.APIError as error:
            if error.code in TRANSIENT:
                raise Transient(str(error)) from error
            raise
        except httpx2.TransportError as error:
            raise Transient(str(error)) from error
        return response.embeddings[0].values


class Gateway:
    def __init__(
        self,
        provider,
        model,
        *,
        requests_per_minute=None,
        attempts=3,
        cache_dir=None,
        embedding_model=None,
        sleep=time.sleep,
        clock=time.monotonic,
    ):
        self.provider, self.model = provider, model
        self.embedding_model = embedding_model
        self.interval = 60 / requests_per_minute if requests_per_minute else 0
        self.attempts = attempts
        self.cache_dir = Path(cache_dir) if cache_dir else None
        self.sleep, self.clock = sleep, clock
        self.calls = []  # one record per call, saved to the database later
        self._cache = {}
        self._last_call = None

    @classmethod
    def from_env(cls, **options):
        key, model = os.environ.get("GEMINI_API_KEY"), os.environ.get("LLM_MODEL")
        if not key or not model:
            raise ModelError("Set GEMINI_API_KEY and LLM_MODEL")
        options.setdefault(
            "requests_per_minute", int(os.environ.get("LLM_REQUESTS_PER_MINUTE", "10"))
        )
        options.setdefault("embedding_model", os.environ.get("EMBEDDING_MODEL") or None)
        return cls(GeminiProvider(key), model, **options)

    def ask(self, task, instructions, content, answer: type[BaseModel], use_cache=True):
        """Return the model's reply as an `answer` object, or raise ModelError."""
        schema = answer.model_json_schema()
        key = hashlib.sha256(
            json.dumps([self.model, instructions, content, schema]).encode()
        ).hexdigest()
        if use_cache and (text := self._cached(key)) is not None:
            self._log(task, cached=True, ok=True)
            return answer.model_validate_json(text)

        problem = None
        for attempt in range(self.attempts):
            if attempt:
                self.sleep(2**attempt)
            self._wait_for_turn()
            started = self.clock()
            try:
                text, tokens = self.provider.generate(self.model, instructions, content, schema)
                parsed = answer.model_validate_json(text or "")
            except (Transient, ValidationError) as error:
                problem = error
                self._log(
                    task, ok=False, seconds=self.clock() - started, error=type(error).__name__
                )
                continue
            except Exception as error:
                self._log(task, ok=False, error=type(error).__name__)
                raise ModelError(f"{task}: {error}") from error
            self._log(task, ok=True, seconds=self.clock() - started, tokens=tokens)
            self._store(key, text)
            return parsed
        raise ModelError(f"{task}: no usable answer after {self.attempts} tries: {problem}")

    def embed(self, texts):
        """One vector for each text, or raise ModelError. Retried, not rate limited."""
        if not self.embedding_model:
            raise ModelError("Set EMBEDDING_MODEL")
        return [self._embed(text) for text in texts]

    def _embed(self, text):
        def log(**details):
            self._log("embed", model=self.embedding_model, **details)

        problem = None
        for attempt in range(self.attempts):
            if attempt:
                self.sleep(2**attempt)
            try:
                numbers = self.provider.embed(self.embedding_model, text)
                if len(numbers) != DIMENSIONS:
                    raise ValueError(f"expected {DIMENSIONS} numbers, got {len(numbers)}")
            except Transient as error:
                problem = error
                log(ok=False, error=type(error).__name__)
                continue
            except Exception as error:
                log(ok=False, error=type(error).__name__)
                raise ModelError(f"embed: {error}") from error
            log(ok=True)
            return numbers
        raise ModelError(f"embed: no answer after {self.attempts} tries: {problem}")

    def _wait_for_turn(self):
        if self._last_call is not None:
            wait = self._last_call + self.interval - self.clock()
            if wait > 0:
                self.sleep(wait)
        self._last_call = self.clock()

    def _cached(self, key):
        if key in self._cache:
            return self._cache[key]
        if self.cache_dir and (path := self.cache_dir / f"{key}.json").exists():
            return path.read_text(encoding="utf-8")
        return None

    def _store(self, key, text):
        self._cache[key] = text
        if self.cache_dir:
            self.cache_dir.mkdir(parents=True, exist_ok=True)
            (self.cache_dir / f"{key}.json").write_text(text, encoding="utf-8")

    def _log(self, task, **details):
        self.calls.append({"task": task, "model": self.model, "cached": False} | details)
