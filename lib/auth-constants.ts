import type { Role } from "@/lib/types";

/** Cookie that remembers which demo account is signed in (demo mode only). */
export const DEMO_COOKIE = "ev_demo_user";

/** Pages that need someone signed in. Checked early in proxy.ts. */
export const PROTECTED_PATHS = ["/review", "/admin", "/my"];

/** Higher number = more access. Citizens send claims; admins review them and run the workspace. */
export const ROLE_RANK: Record<Role, number> = { USER: 0, ADMIN: 1 };
