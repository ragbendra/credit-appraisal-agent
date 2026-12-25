-- What the pipeline is doing or waiting for, so the screen can show it.
ALTER TABLE cases ADD COLUMN step text;

-- 'run' starts the pipeline. 'resume' wakes it after the officer has done something.
ALTER TABLE jobs ADD COLUMN kind text NOT NULL DEFAULT 'run' CHECK (kind IN ('run', 'resume'));
ALTER TABLE jobs ADD COLUMN attempts integer NOT NULL DEFAULT 0;
ALTER TABLE jobs ADD COLUMN thread text;

DROP INDEX one_open_job;
CREATE UNIQUE INDEX one_open_run ON jobs (case_id)
    WHERE kind = 'run' AND status IN ('queued', 'running');
