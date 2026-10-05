-- V17.2: the previous migration (20260918093000_fix_pgcrypto_search_path_v171)
-- did NOT actually fix the "function gen_random_bytes(integer) does not
-- exist" bug, even though it looked correct in `pg_get_functiondef` output.
--
-- Root cause of why the "fix" didn't fix anything: it used
--   set search_path to 'public, extensions'
-- with the whole list as ONE quoted string literal. Postgres parses that as
-- a search_path containing a SINGLE schema whose name is literally the text
-- "public, extensions" (comma and space included) — not as two schemas
-- "public" and "extensions". Confirmed live: after running that exact SET,
-- `current_setting('search_path')` returned the single malformed element
-- `"public, extensions"` (quoted, because the identifier itself contains a
-- comma) instead of two separate elements. Since a schema literally named
-- "public, extensions" doesn't exist, unqualified calls to gen_random_bytes()
-- (which lives in the real "extensions" schema) kept failing to resolve —
-- exactly the error the user kept seeing after V17.1 shipped.
--
-- Fix: use the correct multi-schema syntax — unquoted, comma-separated
-- identifiers — which Postgres parses as a real two-element search_path.
-- Confirmed live after this migration: proconfig now reads
-- `search_path=public, extensions` (two clean elements, no wrapping quotes)
-- and `gen_random_bytes(20)` resolves correctly under it.
--
-- Function bodies are untouched, same 4 functions as V17.1.

alter function public.generate_hcga_candidate_self_fill_link(uuid) set search_path to public, extensions;
alter function public.admin_set_employee_password(uuid, text) set search_path to public, extensions;
alter function public.verify_payroll_pin(text) set search_path to public, extensions;
alter function public.change_payroll_pin(text, text) set search_path to public, extensions;
