import "server-only";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { cache } from "react";
import { DEMO_COOKIE, ROLE_RANK } from "@/lib/auth-constants";
import { adminEmails, hasDatabase, hasSupabase } from "@/lib/config";
import { getProfile } from "@/lib/data";
import { DEMO_USERS } from "@/lib/data/demo-data";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { AppUser, Role } from "@/lib/types";

/**
 * Returns the signed-in person, or null.
 * `cache` makes sure we only look it up once per request, even if many
 * components ask for it.
 */
export const getCurrentUser = cache(async (): Promise<AppUser | null> => {
  // Sign-in depends on the visitor's cookies, so it is never pre-rendered (also stops
  // Next.js warning about the time-based session check inside the Supabase client).
  await connection();
  if (!hasSupabase) {
    const key = (await cookies()).get(DEMO_COOKIE)?.value;
    return key && key in DEMO_USERS ? DEMO_USERS[key as keyof typeof DEMO_USERS] : null;
  }

  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) return null;

  const email = claims.email ?? "";
  const user = (await findProfile(claims.sub)) ?? { id: claims.sub, email, name: null, role: defaultRoleFor(email) };

  // Passwords are for admins only; citizens sign in with Google. A password session for anyone
  // else (for example an account made straight through the Supabase API) is ignored.
  if (signedInWithPassword(claims) && user.role !== "ADMIN") return null;
  return user;
});

function signedInWithPassword(claims: object): boolean {
  const amr = (claims as { amr?: unknown }).amr;
  return Array.isArray(amr) && amr.some((entry) => (entry as { method?: string })?.method === "password");
}

/**
 * Reads someone's profile (and so their role). Without a database connection (for example a local
 * copy that only has the Supabase keys), data lives in memory, so the role is read straight from
 * the Supabase Profile table with the secret key instead.
 */
export async function findProfile(id: string): Promise<AppUser | null> {
  const profile = await getProfile(id);
  if (profile || hasDatabase) return profile;
  const client = createSupabaseAdminClient();
  if (!client) return null;
  const { data } = await client.from("Profile").select("id, email, name, role").eq("id", id).maybeSingle();
  return (data as AppUser | null) ?? null;
}

export function defaultRoleFor(email: string): Role {
  return adminEmails.includes(email.toLowerCase()) ? "ADMIN" : "USER";
}

export function hasRole(user: AppUser | null, role: Role): boolean {
  return Boolean(user && ROLE_RANK[user.role] >= ROLE_RANK[role]);
}

/** Use at the top of a protected page or Server Action. */
export async function requireUser(next: string): Promise<AppUser> {
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`);
  return user;
}

export async function requireRole(role: Role, next: string): Promise<AppUser> {
  const user = await requireUser(next);
  if (!hasRole(user, role)) redirect(`/login?error=forbidden&next=${encodeURIComponent(next)}`);
  return user;
}
