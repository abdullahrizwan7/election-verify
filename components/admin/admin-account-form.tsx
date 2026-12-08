"use client";

import { useActionState, useEffect, useRef } from "react";
import { Check, Loader2 } from "lucide-react";
import { saveAdminAccountAction, type AdminAccountState } from "@/app/admin/users/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/** Create an admin account (admin ID + password), or set a new password for an existing person. */
export function AdminAccountForm() {
  const [state, action, pending] = useActionState<AdminAccountState, FormData>(saveAdminAccountAction, {});
  const formRef = useRef<HTMLFormElement>(null);

  // Clear the form after a successful save, so the password doesn't stay on screen.
  useEffect(() => {
    if (state.saved) formRef.current?.reset();
  }, [state]);

  return (
    <form ref={formRef} action={action} className="grid gap-4 sm:grid-cols-2">
      <div className="space-y-1.5">
        <Label htmlFor="new-admin-id">Admin ID (email address)</Label>
        <Input id="new-admin-id" name="id" type="email" autoComplete="off" required placeholder="name@example.com" className="h-11 rounded-2xl" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="new-admin-name">Name (optional)</Label>
        <Input id="new-admin-name" name="name" type="text" autoComplete="off" maxLength={80} className="h-11 rounded-2xl" />
      </div>
      <div className="space-y-1.5 sm:col-span-2">
        <Label htmlFor="new-admin-password">Password</Label>
        <Input
          id="new-admin-password"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={10}
          maxLength={72}
          className="h-11 rounded-2xl"
        />
        <p className="text-xs text-muted-foreground">At least 10 characters. Share it with the new admin in person, not by email.</p>
      </div>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
        <Button type="submit" disabled={pending} className="h-11 rounded-full px-6">
          {pending ? <Loader2 className="animate-spin" aria-hidden /> : null} Save admin
        </Button>
        {state.saved && !pending && (
          <span className="flex items-center gap-1.5 text-sm font-semibold text-emerald-700 dark:text-emerald-300" role="status">
            <Check className="size-4" aria-hidden /> {state.saved}
          </span>
        )}
        {state.error && (
          <span className="text-sm text-destructive" role="alert">
            {state.error}
          </span>
        )}
      </div>
    </form>
  );
}
