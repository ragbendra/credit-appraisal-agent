# One image for the api and, from stage 10, the worker.
FROM python:3.12.16-slim-trixie AS build
WORKDIR /build
COPY backend/pyproject.toml .
# Only the dependencies are installed; the code is copied into the final stage.
RUN python -c "import tomllib; print(*tomllib.load(open('pyproject.toml', 'rb'))['project']['dependencies'], sep='\n')" > requirements.txt \
    && python -m venv /venv \
    && /venv/bin/pip install --no-cache-dir -r requirements.txt

FROM python:3.12.16-slim-trixie
RUN useradd --system --uid 10001 app
WORKDIR /srv
COPY --from=build /venv /venv
COPY backend/app backend/app
COPY policy policy
ENV PATH=/venv/bin:$PATH PYTHONPATH=/srv/backend PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
USER app
EXPOSE 8000
CMD ["uvicorn", "app.api.main:app", "--host", "0.0.0.0", "--port", "8000"]
