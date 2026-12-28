"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { authEnabled, useUser } from "@/lib/auth";
import { Icon, type IconName } from "./Icon";

const TABS: { href: string; label: string; icon: IconName; match: (p: string) => boolean }[] = [
  { href: "/", label: "Train", icon: "dumbbell", match: (p) => p === "/" || p.startsWith("/routines") || p.startsWith("/workout") || p.startsWith("/settings") },
  { href: "/exercises", label: "Exercises", icon: "book", match: (p) => p.startsWith("/exercises") },
  { href: "/progress", label: "Progress", icon: "chart", match: (p) => p.startsWith("/progress") },
  { href: "/coach", label: "Coach", icon: "spark", match: (p) => p.startsWith("/coach") },
];

export function Nav() {
  const path = usePathname() ?? "/";
  const { user, loading } = useUser();
  // Signed-out visitors only ever see the sign-in page, so there's nowhere to go.
  if (authEnabled && path === "/login" && (loading || !user)) return null;
  return (
    <nav className="tabs" aria-label="Main">
      {TABS.map((t) => (
        <Link key={t.href} href={t.href} aria-current={t.match(path) ? "page" : undefined}>
          <Icon name={t.icon} size={24} />
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
