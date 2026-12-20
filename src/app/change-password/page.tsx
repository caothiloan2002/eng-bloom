import { redirect } from "next/navigation";
import { ActionForm } from "@/components/ActionForm";
import { currentUser } from "@/lib/auth";
import { changePassword } from "../actions";

export default async function ChangePasswordPage() {
  if (!(await currentUser())) redirect("/login");
  return (
    <div className="card mx-auto mt-10 max-w-sm">
      <h1 className="mb-1">Change your password</h1>
      <p className="mb-4 text-sm text-slate-500">This is your first login. Please choose a new password of your own.</p>
      <ActionForm action={changePassword} submit="Save password">
        <input name="password" type="password" className="input" placeholder="New password (at least 8 characters)" required />
        <input name="confirm" type="password" className="input" placeholder="Repeat the password" required />
      </ActionForm>
    </div>
  );
}
