-- One memo for each calculation. A memo of an older calculation is not shown.
CREATE TABLE memos (
    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    case_id     bigint NOT NULL REFERENCES cases,
    result_id   bigint NOT NULL UNIQUE REFERENCES results,
    data        jsonb NOT NULL,
    created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER append_only BEFORE UPDATE OR DELETE ON memos
    FOR EACH ROW EXECUTE FUNCTION refuse_change();
