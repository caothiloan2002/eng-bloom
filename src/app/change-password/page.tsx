import { redirect } from "next/navigation";
import { ActionForm } from "@/components/ActionForm";
import { currentUser } from "@/lib/auth";
import { changePassword } from "../actions";

export default async function ChangePasswordPage() {
  if (!(await currentUser())) redirect("/login");
  return (
    <div className="wrap max-w-md space-y-5 py-10">
      <h1>Choose your password</h1>
      <p>This is your first login. Choose a password that only you know.</p>
      <ActionForm action={changePassword} submit="Save password" className="space-y-4">
        <label className="block font-semibold">New password<input name="password" type="password" className="input mt-1 font-normal" autoComplete="new-password" required /><span className="font-normal text-muted">At least 8 characters</span></label>
        <label className="block font-semibold">Repeat the password<input name="confirm" type="password" className="input mt-1 font-normal" autoComplete="new-password" required /></label>
      </ActionForm>
    </div>
  );
}
