import { PickFromList } from "@/components/pages";
import { PmProjects, type PmProject } from "@/components/projects/pm-projects";
import { createClient } from "@/lib/supabase/server";

export default async function ProjectsPage() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const { data: session } = await supabase.from("session_roles").select("role_key").eq("user_id", auth?.claims?.sub ?? "").maybeSingle();
  if (session?.role_key !== "pm") return <PickFromList kind="projects" />;
  // Row level security gives a PM only the leads of projects they run.
  const { data, error } = await supabase.from("leads").select("id, contact_name, lead_briefs(project_name)").order("stage_changed_at", { ascending: false });
  const projects: PmProject[] | null = error
    ? null
    : data.map((row) => {
        const brief = Array.isArray(row.lead_briefs) ? row.lead_briefs[0] : row.lead_briefs;
        return { id: row.id, contact_name: row.contact_name, project_name: (brief as { project_name?: string } | null)?.project_name ?? null };
      });
  return <PmProjects projects={projects} />;
}
