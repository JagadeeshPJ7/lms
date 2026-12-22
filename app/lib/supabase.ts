import { createClient } from "@supabase/supabase-js";

// One shared browser client, so every page uses the same sign-in session.
export const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
);
