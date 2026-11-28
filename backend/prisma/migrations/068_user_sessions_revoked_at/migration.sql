BEGIN;
-- An administrator signed this account out of every device at this moment:
-- access tokens issued before it are refused even though they have not expired.
ALTER TABLE users ADD COLUMN sessions_revoked_at TIMESTAMPTZ;
COMMIT;
