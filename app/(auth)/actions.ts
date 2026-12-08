"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { defaultRoleFor, findProfile } from "@/lib/auth";
import { DEMO_COOKIE } from "@/lib/auth-constants";
import { hasSupabase } from "@/lib/config";
import { logAction, saveProfile } from "@/lib/data";
import { DEMO_USERS } from "@/lib/data/demo-data";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type AdminSignInState = { error?: string };

/** Only allow redirects to pages on this site (never to another website). */
function safeNext(value: FormDataEntryValue | null, fallback = "/"): string {
  const next = typeof value === "string" ? value : "";
  return next.startsWith("/") && !next.startsWith("//") ? next : fallback;
}

async function siteOrigin(): Promise<string> {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL;
  const h = await headers();
  return h.get("origin") ?? `http://${h.get("host") ?? "localhost:3000"}`;
}

const adminSignInSchema = z.object({
  id: z.email({ error: "Enter your admin ID. It is the email address your admin account was made with." }),
  password: z.string().min(1, { error: "Enter your password." }).max(200),
});

/**
 * Admins sign in with their admin ID (an email address) and a password.
 * Citizens use Google, so a password account that is not an admin is signed out again.
 */
export async function adminSignIn(_prev: AdminSignInState, formData: FormData): Promise<AdminSignInState> {
  if (!hasSupabase) return { error: "Admin sign-in needs Supabase. Use the demo accounts instead." };

  const parsed = adminSignInSchema.safeParse({
    id: String(formData.get("id") ?? "").trim().toLowerCase(),
    password: String(formData.get("password") ?? ""),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check your admin ID and password." };

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email: parsed.data.id, password: parsed.data.password });
  if (error?.status === 429) return { error: "Too many attempts. Wait a minute, then try again." };
  if (error || !data.user) return { error: "That admin ID and password don't match." };

  const email = data.user.email ?? parsed.data.id;
  const profile = await findProfile(data.user.id);
  const isAdmin = profile ? profile.role === "ADMIN" : defaultRoleFor(email) === "ADMIN";
  if (!isAdmin) {
    await supabase.auth.signOut();
    return { error: "This account is not an admin. Citizens sign in with Google." };
  }

  if (!profile) await saveProfile({ id: data.user.id, email, name: null, role: "ADMIN" });
  await logAction({ actorId: data.user.id, action: "user.signed_in", meta: { method: "password" } });

  const next = safeNext(formData.get("next"), "/review");
  redirect(next === "/" ? "/review" : next);
}

/** Asks Supabase whether the Google provider is switched on (Authentication → Sign In / Providers). */
async function isGoogleEnabled(): Promise<boolean> {
  try {
    const response = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/settings`, {
      headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "" },
      signal: AbortSignal.timeout(8_000),
    });
    const settings = (await response.json()) as { external?: { google?: boolean } };
    return Boolean(settings.external?.google);
  } catch {
    return true; // couldn't check: let Supabase decide
  }
}

export async function signInWithGoogle(formData: FormData) {
  const next = safeNext(formData.get("next"));
  // Without this check, people would land on Supabase's raw "provider is not enabled" error.
  if (!(await isGoogleEnabled())) redirect(`/login?error=google-off&next=${encodeURIComponent(next)}`);
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${await siteOrigin()}/auth/callback?next=${encodeURIComponent(next)}` },
  });
  if (error || !data.url) redirect("/login?error=oauth");
  redirect(data.url);
}

/** Demo mode only: sign in as one of the sample accounts. */
export async function demoSignIn(formData: FormData) {
  if (hasSupabase) redirect("/login");

  const role = String(formData.get("role"));
  if (!(role in DEMO_USERS)) redirect("/login");

  (await cookies()).set(DEMO_COOKIE, role, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });

  const defaultPage = role === "citizen" ? "/submit" : "/review";
  const next = safeNext(formData.get("next"), defaultPage);
  redirect(next === "/" ? defaultPage : next);
}

export async function signOut() {
  if (hasSupabase) {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.signOut();
  } else {
    (await cookies()).delete(DEMO_COOKIE);
  }
  redirect("/");
}
