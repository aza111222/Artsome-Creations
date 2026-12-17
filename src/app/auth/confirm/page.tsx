import { ConfirmEmail } from "@/components/auth/confirm-email";

type Search = { searchParams: Promise<{ token_hash?: string | string[]; type?: string | string[] }> };

export default async function ConfirmPage({ searchParams }: Search) {
  const { token_hash: tokenHash, type } = await searchParams;
  return (
    <ConfirmEmail
      tokenHash={typeof tokenHash === "string" ? tokenHash : ""}
      type={type === "email" || type === "invite" || type === "recovery" || type === "email_change" ? type : null}
    />
  );
}
