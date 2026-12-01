"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { Role } from "@/lib/roles";

export type CurrentUser = { id: string; name: string; role: Role; roles: Role[] };

const Context = createContext<CurrentUser | null>(null);

export function CurrentUserProvider({ user, children }: { user: CurrentUser; children: ReactNode }) {
  return <Context value={user}>{children}</Context>;
}

export function useCurrentUser() {
  const user = useContext(Context);
  if (!user) throw new Error("useCurrentUser must be used on a signed-in page");
  return user;
}
