-- Export one website from Umami's PostgreSQL database as NDJSON for scripts/import-umami.mjs. Read-only.
--   psql -qAtX -v website_id=<uuid> -f scripts/umami-export.sql "$UMAMI_DATABASE_URL" > umami.ndjson
-- The file holds visitor data: keep it private and delete it after the import.
\set ON_ERROR_STOP on
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
SELECT json_build_object('table', 'session', 'row', row_to_json(t))::text
  FROM session t WHERE t.website_id = :'website_id';
SELECT json_build_object('table', 'website_event', 'row', row_to_json(t))::text
  FROM website_event t WHERE t.website_id = :'website_id';
SELECT json_build_object('table', 'event_data', 'row', row_to_json(t))::text
  FROM event_data t WHERE t.website_id = :'website_id';
SELECT json_build_object('table', 'session_data', 'row', row_to_json(t))::text
  FROM session_data t WHERE t.website_id = :'website_id';
COMMIT;
