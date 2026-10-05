-- V17.1: fix "function gen_random_bytes(integer) does not exist" bug reported
-- by user when clicking "Buat / Perbarui Tautan" on the candidate biodata
-- self-fill link generator.
--
-- Root cause: Supabase installs the pgcrypto extension's functions
-- (gen_random_bytes, crypt, digest, hmac, gen_salt) into the "extensions"
-- schema, not "public". Any SECURITY DEFINER function declared with
-- `set search_path to 'public'` cannot resolve those calls at runtime,
-- because the function-level search_path setting overrides the session/
-- database default for the duration of the call.
--
-- Fix: widen search_path to `'public, extensions'` on every function that
-- calls a pgcrypto function. Function bodies are untouched.
--
-- generate_hcga_candidate_self_fill_link: the function actually reported
-- broken by the user (calls gen_random_bytes via encode()).
-- admin_set_employee_password / verify_payroll_pin / change_payroll_pin:
-- same latent bug (crypt()/digest() calls), fixed proactively before they
-- are hit in production.

alter function public.generate_hcga_candidate_self_fill_link(uuid) set search_path to 'public, extensions';
alter function public.admin_set_employee_password(uuid, text) set search_path to 'public, extensions';
alter function public.verify_payroll_pin(text) set search_path to 'public, extensions';
alter function public.change_payroll_pin(text, text) set search_path to 'public, extensions';
