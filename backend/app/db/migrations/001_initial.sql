-- Memos and policy chunks get their tables when those features are built.

CREATE TABLE cases (
    id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name            text NOT NULL,
    status          text NOT NULL DEFAULT 'draft'
                    CHECK (status IN ('draft', 'queued', 'running', 'review', 'error', 'closed')),
    version         integer NOT NULL DEFAULT 1,
    reading         jsonb,          -- what the checks need to run again
    error           text,
    decision        text CHECK (decision IN ('approve', 'refer', 'decline')),
    decision_reason text,
    decided_at      timestamptz,
    created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE documents (
    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    case_id     bigint NOT NULL REFERENCES cases,
    name        text NOT NULL,
    sha256      text NOT NULL,
    kind        text,               -- NULL when it could not be identified
    month       text,               -- bank statements only
    page_sizes  jsonb NOT NULL,
    content     bytea NOT NULL,
    uploaded_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (case_id, name)
);

CREATE TABLE case_values (
    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    case_id     bigint NOT NULL REFERENCES cases,
    key         text NOT NULL,
    value       text,               -- numbers as exact decimal text
    is_number   boolean NOT NULL,
    text        text,               -- as printed
    status      text NOT NULL,
    reason      text,
    problem     text,
    officer     text,
    document    text,
    page        integer,
    box         jsonb,
    UNIQUE (case_id, key)
);

CREATE TABLE value_history (
    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    case_id     bigint NOT NULL REFERENCES cases,
    key         text NOT NULL,
    action      text NOT NULL,
    old_value   text,
    new_value   text,
    reason      text,
    created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE transactions (
    case_id     bigint NOT NULL REFERENCES cases,
    key         text NOT NULL,
    day         date NOT NULL,
    narration   text NOT NULL,
    debit       numeric NOT NULL,
    credit      numeric NOT NULL,
    category    text NOT NULL,
    sorted_by   text NOT NULL,
    PRIMARY KEY (case_id, key)
);

-- One row for each calculation. The newest is the current one.
CREATE TABLE results (
    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    case_id     bigint NOT NULL REFERENCES cases,
    data        jsonb NOT NULL,
    created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE dismissals (
    case_id     bigint NOT NULL REFERENCES cases,
    flag_key    text NOT NULL,
    reason      text NOT NULL,
    created_at  timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (case_id, flag_key)
);

CREATE TABLE audit_events (
    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    case_id     bigint NOT NULL REFERENCES cases,
    action      text NOT NULL,
    detail      jsonb NOT NULL,
    created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE model_calls (
    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    case_id     bigint REFERENCES cases,
    task        text NOT NULL,
    model       text NOT NULL,
    cached      boolean NOT NULL,
    ok          boolean NOT NULL,
    seconds     double precision,
    tokens      integer,
    error       text,
    created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE jobs (
    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    case_id     bigint NOT NULL REFERENCES cases,
    status      text NOT NULL DEFAULT 'queued'
                CHECK (status IN ('queued', 'running', 'done', 'failed')),
    error       text,
    created_at  timestamptz NOT NULL DEFAULT now(),
    updated_at  timestamptz NOT NULL DEFAULT now()
);
-- A case can have only one job waiting or running.
CREATE UNIQUE INDEX one_open_job ON jobs (case_id) WHERE status IN ('queued', 'running');

CREATE TABLE idempotency_keys (
    key         text PRIMARY KEY,
    request     text NOT NULL,      -- hash of the request that used the key
    status      integer,
    response    jsonb,
    created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE FUNCTION refuse_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION '% is append-only', TG_TABLE_NAME;
END
$$;

CREATE TRIGGER append_only BEFORE UPDATE OR DELETE ON value_history
    FOR EACH ROW EXECUTE FUNCTION refuse_change();
CREATE TRIGGER append_only BEFORE UPDATE OR DELETE ON audit_events
    FOR EACH ROW EXECUTE FUNCTION refuse_change();
CREATE TRIGGER append_only BEFORE UPDATE OR DELETE ON results
    FOR EACH ROW EXECUTE FUNCTION refuse_change();
