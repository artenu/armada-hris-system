import { createClient } from "@supabase/supabase-js";

export const supabase = createClient(
  "https://ixydwqxwxchfazuajuit.supabase.co",
  "sb_publishable_WkpiRW7faXwAmPK-dG3qBA_UpPkyUbf",
  { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } },
);

export const createActivationClient = () =>
  createClient(
    "https://ixydwqxwxchfazuajuit.supabase.co",
    "sb_publishable_WkpiRW7faXwAmPK-dG3qBA_UpPkyUbf",
    { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } },
  );
