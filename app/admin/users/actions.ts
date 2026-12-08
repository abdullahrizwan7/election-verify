"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { listProfiles, logAction, saveProfile, setRole } from "@/lib/data";
import { createSupabaseAdminClient, findAuthUserId } from "@/lib/supabase/admin";
import type { Role } from "@/lib/types";

export type RoleState = { error?: string; saved?: string };

const ROLES: Role[] = ["USER", "ADMIN"];

/** Admins change what someone can do. Every change is written to the activity log. */
export async function setRoleAction(_prev: RoleState, formData: FormData): Promise<RoleState> {
  const admin = await requireRole("ADMIN", "/admin/users");
  const userId = String(formData.get("userId") ?? "");
  const role = String(formData.get("role") ?? "") as Role;

  if (!userId || !ROLES.includes(role)) return { error: "Choose a valid role." };
  // Admins can't demote themselves, so the workspace never ends up without an admin by accident.
  if (userId === admin.id && role !== "ADMIN") return { error: "You can't remove your own admin access." };

  await setRole(userId, role);
  await logAction({ actorId: admin.id, action: "user.role_changed", meta: { userId, role } });
  revalidatePath("/admin/users");
  return { saved: userId };
}

export type AdminAccountState = { error?: string; saved?: string };

const adminAccountSchema = z.object({
  id: z.email({ error: "Enter an email address. It becomes the admin ID." }),
  name: z.string().trim().max(80),
  password: z
    .string()
    .min(8, { error: "Use at least 8 characters for the password." })
    .max(72, { error: "Use at most 72 characters for the password." }),
});

/**
 * Creates an admin account with an admin ID (email) and password, or sets a new password for
 * someone who already has an account (they become an admin). The password itself is never stored
 * by the app or written to the activity log; only Supabase Auth keeps it, hashed.
 */
export async function saveAdminAccountAction(_prev: AdminAccountState, formData: FormData): Promise<AdminAccountState> {
  const admin = await requireRole("ADMIN", "/admin/users");
  const parsed = adminAccountSchema.safeParse({
    id: String(formData.get("id") ?? "").trim().toLowerCase(),
    name: String(formData.get("name") ?? ""),
    password: String(formData.get("password") ?? ""),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the form." };

  const client = createSupabaseAdminClient();
  if (!client) return { error: "Admin passwords need SUPABASE_SECRET_KEY in the server settings." };

  const { id: email, name, password } = parsed.data;
  const profile = (await listProfiles()).find((p) => p.email.toLowerCase() === email);
  // Look the sign-in account up in Supabase itself: a profile can outlive its account
  // (for example when the account was deleted in the Supabase dashboard).
  let userId = await findAuthUserId(client, email);
  const created = !userId;

  if (userId) {
    const { error } = await client.auth.admin.updateUserById(userId, { password, email_confirm: true });
    if (error) return { error: error.message };
  } else {
    const { data, error } = await client.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: name ? { full_name: name } : undefined,
    });
    if (error || !data.user) return { error: error?.message ?? "Couldn't create the account." };
    userId = data.user.id;
  }

  if (!profile) {
    await saveProfile({ id: userId, email, name: name || null, role: "ADMIN" });
  } else if (profile.id !== userId) {
    // Move the old profile (and its activity log entries) to the new sign-in account.
    const { error } = await client.from("Profile").update({ id: userId, role: "ADMIN" }).eq("id", profile.id);
    if (error) return { error: `The account was saved, but its profile couldn't be updated: ${error.message}` };
    await client.from("AuditLog").update({ actorId: userId }).eq("actorId", profile.id);
  } else if (profile.role !== "ADMIN") {
    await setRole(userId, "ADMIN");
  }

  await logAction({
    actorId: admin.id,
    action: created ? "user.admin_created" : "user.admin_password_set",
    meta: { userId, email },
  });
  revalidatePath("/admin/users");
  return {
    saved: created
      ? `Admin account created. ${email} can now sign in with this password.`
      : `New password saved. ${email} is an admin and can sign in with it.`,
  };
}
