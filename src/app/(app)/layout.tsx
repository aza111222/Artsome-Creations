import type { ReactNode } from "react";
import { AppShell } from "@/components/shell/app-shell";

// The role is fixed until sign-in exists. It will come from the user's session.
export default function SignedInLayout({ children }: { children: ReactNode }) {
  return <AppShell role="client">{children}</AppShell>;
}
