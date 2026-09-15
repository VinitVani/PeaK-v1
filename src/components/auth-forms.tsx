"use client";

import { useActionState } from "react";
import { signIn, signUp, type AuthState } from "@/lib/actions";
import { IconAlert } from "./icons";
import { Button, Field } from "./ui";

const initial: AuthState = { error: null };

function ErrorLine({ error }: { error: string | null }) {
  if (!error) return null;
  return (
    <p role="alert" className="flex items-start gap-2 text-[13px] text-bad bg-bad-bg rounded-lg px-3 py-2">
      <IconAlert className="mt-0.5 shrink-0" /> {error}
    </p>
  );
}

/** SEC-12: the username is never pre-filled from the account; UI-10: it's kept after a failed attempt. */
export function LoginForm() {
  const [state, action, pending] = useActionState(signIn, initial);
  return (
    <form action={action} className="space-y-4">
      <Field label="Username">
        <input name="username" defaultValue={state.username ?? ""} autoComplete="username" required autoFocus />
      </Field>
      <Field label="Password">
        <input name="password" type="password" autoComplete="current-password" required maxLength={256} />
      </Field>
      <ErrorLine error={state.error} />
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  );
}

export function SignupForm() {
  const [state, action, pending] = useActionState(signUp, initial);
  return (
    <form action={action} className="space-y-4">
      <Field label="Username">
        <input name="username" defaultValue={state.username ?? ""} autoComplete="username" required minLength={2} maxLength={40} autoFocus />
      </Field>
      <Field label="Password" hint="At least 8 characters.">
        <input name="password" type="password" autoComplete="new-password" required minLength={8} maxLength={256} />
      </Field>
      <Field label="Confirm password">
        <input name="confirm" type="password" autoComplete="new-password" required minLength={8} maxLength={256} />
      </Field>
      <ErrorLine error={state.error} />
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? "Creating…" : "Create account"}
      </Button>
    </form>
  );
}
