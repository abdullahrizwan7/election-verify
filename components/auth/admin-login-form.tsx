"use client";

import { useActionState } from "react";
import { ArrowRight, KeyRound, Loader2, ShieldCheck } from "lucide-react";
import { adminSignIn, type AdminSignInState } from "@/app/(auth)/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const initialState: AdminSignInState = {};

/** Admins sign in with the admin ID (an email address) and password another admin gave them. */
export function AdminLoginForm({ next }: { next: string }) {
  const [state, formAction, pending] = useActionState(adminSignIn, initialState);

  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="next" value={next} />
      <div className="space-y-1.5">
        <Label htmlFor="admin-id">Admin ID</Label>
        <div className="relative">
          <ShieldCheck className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            id="admin-id"
            name="id"
            type="email"
            autoComplete="username"
            placeholder="admin@example.com"
            required
            className="h-13 rounded-2xl pl-11 text-[15px]"
            aria-invalid={Boolean(state.error) || undefined}
          />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="admin-password">Password</Label>
        <div className="relative">
          <KeyRound className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            id="admin-password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            className="h-13 rounded-2xl pl-11 text-[15px]"
            aria-invalid={Boolean(state.error) || undefined}
          />
        </div>
      </div>
      {state.error && (
        <p className="text-sm text-destructive" role="alert">
          {state.error}
        </p>
      )}
      <Button type="submit" variant="outline" className="group h-13 w-full rounded-full text-[15px]" disabled={pending}>
        {pending ? <Loader2 className="animate-spin" aria-hidden /> : null}
        {pending ? "Signing in…" : "Sign in as admin"}
        {!pending && <ArrowRight className="transition-transform group-hover:translate-x-0.5" aria-hidden />}
      </Button>
    </form>
  );
}
