import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";
import { currentUser } from "@/lib/auth";
import { logout } from "./actions";

export const metadata: Metadata = { title: "Eng Bloom", description: "Speaking practice, lesson by lesson" };

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const u = await currentUser();
  return (
    <html lang="en">
      <body className="min-h-screen">
        <header className="border-b bg-white">
          <div className="mx-auto flex max-w-5xl items-center gap-4 px-4 py-3">
            <Link href="/" className="text-lg font-bold text-rose-600">🌱 Eng Bloom</Link>
            {u && (
              <>
                <span className="ml-auto text-sm text-slate-500">{u.display_name}</span>
                {u.role === "student" && <Link href="/student/settings" className="text-sm">Settings</Link>}
                <form action={logout}><button className="btn-ghost">Log out</button></form>
              </>
            )}
          </div>
        </header>
        <main className="mx-auto max-w-5xl px-4 py-6">{children}</main>
      </body>
    </html>
  );
}
