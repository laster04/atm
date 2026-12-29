-- Raised when a password changes; sign-ins from before then stop working.
ALTER TABLE "users" ADD COLUMN "session_version" INTEGER NOT NULL DEFAULT 0;
