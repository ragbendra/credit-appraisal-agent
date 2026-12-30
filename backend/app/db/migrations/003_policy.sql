CREATE EXTENSION IF NOT EXISTS vector SCHEMA public;

-- The policy split by clause, for citations and officer questions. Rules never use it.
CREATE TABLE policy_chunks (
    id          text PRIMARY KEY,   -- the clause ID
    title       text NOT NULL,
    body        text NOT NULL,
    digest      text NOT NULL,      -- of the model and every chunk, to know when to rebuild
    embedding   public.vector(768) NOT NULL
);
