import type { Metadata } from "next";
import { Grenze_Gotisch, Libre_Franklin } from "next/font/google";
import Link from "next/link";
import "./globals.css";
import { currentUser } from "@/lib/auth";
import { Logo } from "@/components/Logo";
import { UserMenu } from "@/components/UserMenu";

// Both faces cover Vietnamese, which chunk meanings are written in.
const gotisch = Grenze_Gotisch({ subsets: ["latin", "vietnamese"], variable: "--font-gotisch" });
const franklin = Libre_Franklin({ subsets: ["latin", "vietnamese"], variable: "--font-franklin" });

export const metadata: Metadata = { title: "Eng Bloom", description: "Speaking practice, lesson by lesson" };

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const u = await currentUser();
  return (
    <html lang="en" className={`${gotisch.variable} ${franklin.variable}`}>
      <body className="min-h-screen">
        {u && (
          <header className="bg-soot text-paper">
            <div className="wrap flex items-center py-1.5">
              <Link href="/" className="flex min-h-11 items-center gap-2 font-display text-[30px] leading-none font-semibold"><Logo gap="var(--color-soot)" className="size-9" />Eng Bloom</Link>
              <UserMenu name={u.display_name} settings={u.role === "student"} />
            </div>
          </header>
        )}
        <main>{children}</main>
      </body>
    </html>
  );
}
