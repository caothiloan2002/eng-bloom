import { ActionForm } from "@/components/ActionForm";
import { login } from "../actions";

export default function LoginPage() {
  return (
    <div className="card mx-auto mt-10 max-w-sm">
      <h1 className="mb-4">Log in</h1>
      <ActionForm action={login} submit="Log in">
        <input name="login" className="input" placeholder="Username or email" required autoFocus />
        <input name="password" type="password" className="input" placeholder="Password" required />
      </ActionForm>
    </div>
  );
}
