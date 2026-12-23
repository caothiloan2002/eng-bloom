"use client";
import Link from "next/link";
import { useRef } from "react";
import { logout } from "@/app/actions";
import { Icon } from "./Icon";

export function UserMenu({ name, settings }: { name: string; settings: boolean }) {
  const ref = useRef<HTMLDetailsElement>(null);
  return (
    <details ref={ref} className="relative ml-auto" onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && ref.current?.removeAttribute("open")}>
      <summary className="flex items-center gap-2 px-2">{name}<Icon name="down" /></summary>
      <div className="absolute right-0 z-30 flex w-44 flex-col border border-soot bg-paper p-2 text-soot">
        {settings && <Link href="/student/settings" className="link px-3" onClick={() => ref.current?.removeAttribute("open")}>Settings</Link>}
        <form action={logout}><button className="link w-full px-3">Log out</button></form>
      </div>
    </details>
  );
}
