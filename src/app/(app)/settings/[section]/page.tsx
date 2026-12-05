import { redirect } from "next/navigation";
import { SETTINGS_SECTIONS } from "@/lib/settings-sections";

// The layout draws the section; an old or mistyped address goes back to the start.
export default async function Page({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  if (!(SETTINGS_SECTIONS as readonly string[]).includes(section)) redirect("/settings");
  return null;
}
