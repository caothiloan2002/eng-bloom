import { ActionForm } from "@/components/ActionForm";
import { Logo } from "@/components/Logo";
import { login } from "../actions";

export default function LoginPage() {
  return (
    <div className="grid min-h-screen bg-soot md:grid-cols-[3fr_2fr]">
      <div role="img" aria-label="Old engraving: rows of London houses under a railway arch" className="min-h-44 bg-[url(/over-london-by-rail-1872.webp)] bg-cover bg-center" />
      <div className="flex flex-col justify-center gap-6 bg-paper p-6 sm:p-12">
        <h1 className="flex items-center gap-3"><Logo gap="var(--color-paper)" className="size-16" />Eng Bloom</h1>
        <ActionForm action={login} submit="Log in" className="max-w-sm space-y-4">
          <label className="block font-semibold">Username or email<input name="login" className="input mt-1 font-normal" autoComplete="username" required autoFocus /></label>
          <label className="block font-semibold">Password<input name="password" type="password" className="input mt-1 font-normal" autoComplete="current-password" required /></label>
        </ActionForm>
      </div>
    </div>
  );
}
