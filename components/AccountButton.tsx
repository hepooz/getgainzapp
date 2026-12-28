"use client";

import Link from "next/link";
import { authEnabled, useUser } from "@/lib/auth";
import { Icon } from "./Icon";

/** Header button: the user's initial when signed in, a person icon otherwise. Hidden if sign-in isn't set up. */
export function AccountButton() {
  const { user, loading } = useUser();
  if (!authEnabled) return null;
  const label = user ? `Account (${user.email ?? "signed in"})` : "Sign in";
  const initial = (user?.user_metadata?.full_name as string | undefined)?.[0] ?? user?.email?.[0];
  return (
    <Link href="/login" className="button icon ghost" aria-label={label} title={label}>
      {!loading && user && initial ? <span className="avatar">{initial.toUpperCase()}</span> : <Icon name="user" />}
    </Link>
  );
}
