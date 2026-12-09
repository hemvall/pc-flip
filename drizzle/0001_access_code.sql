CREATE TABLE "pc_flip"."code_attempts" (
  "id" integer PRIMARY KEY CHECK ("id" = 1),
  "started_at" timestamptz NOT NULL,
  "attempts" integer NOT NULL CHECK ("attempts" BETWEEN 1 AND 5)
);
