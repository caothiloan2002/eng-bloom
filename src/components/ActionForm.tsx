"use client";
import { useActionState } from "react";
import type { FormState } from "@/app/actions";

export function ActionForm({
  action,
  submit,
  children,
  className = "space-y-3",
  pendingText = "Working...",
}: {
  action: (s: FormState, f: FormData) => Promise<FormState>;
  submit: string;
  children: React.ReactNode;
  className?: string;
  pendingText?: string;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  return (
    <form action={formAction} className={className}>
      {children}
      <button className="btn" disabled={pending}>{pending ? pendingText : submit}</button>
      {state?.error && <p className="text-red-700 text-sm">{state.error}</p>}
      {state?.ok && <p className="text-green-700 text-sm">{state.ok}</p>}
    </form>
  );
}
