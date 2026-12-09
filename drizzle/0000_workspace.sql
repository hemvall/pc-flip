CREATE SCHEMA "pc_flip";
--> statement-breakpoint
CREATE TABLE "pc_flip"."users" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "email" text NOT NULL UNIQUE,
  "password_hash" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pc_flip"."sessions" (
  "token_hash" text PRIMARY KEY,
  "user_id" uuid NOT NULL REFERENCES "pc_flip"."users" ("id") ON DELETE CASCADE,
  "expires_at" timestamptz NOT NULL
);
--> statement-breakpoint
CREATE INDEX "sessions_user_idx" ON "pc_flip"."sessions" ("user_id");
--> statement-breakpoint
CREATE INDEX "sessions_expiry_idx" ON "pc_flip"."sessions" ("expires_at");
--> statement-breakpoint
CREATE TABLE "pc_flip"."workspaces" (
  "user_id" uuid PRIMARY KEY REFERENCES "pc_flip"."users" ("id") ON DELETE CASCADE,
  "data" jsonb NOT NULL
);
