import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { supabaseUrl } from "@/lib/config";

const secretKey = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";

/**
 * Supabase client with the secret key, for managing sign-in accounts (admin IDs and passwords).
 * Server only. Returns null when the secret key is missing.
 */
export function createSupabaseAdminClient(): SupabaseClient | null {
  if (!supabaseUrl || !secretKey) return null;
  return createClient(supabaseUrl, secretKey, { auth: { persistSession: false, autoRefreshToken: false } });
}

/** Finds a sign-in account by email. Supabase has no direct lookup, so this pages through the list. */
export async function findAuthUserId(client: SupabaseClient, email: string): Promise<string | null> {
  const wanted = email.toLowerCase();
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await client.auth.admin.listUsers({ page, perPage: 200 });
    if (error) return null;
    const match = data.users.find((user) => user.email?.toLowerCase() === wanted);
    if (match) return match.id;
    if (data.users.length < 200) return null;
  }
  return null;
}
