"use client";

import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { useCurrentUser } from "@/components/current-user";
import { useLanguage } from "@/lib/i18n";
import type { Dictionary } from "@/lib/i18n/en";
import type { Role } from "@/lib/roles";
import { createClient } from "@/lib/supabase/client";
import { NO_DETAILS, type Details } from "@/lib/profile";
import { filterUsers, userError, type UserFilter, type UserRow } from "@/lib/users";
import { AccessTable } from "./access-table";
import { ListToolbar } from "@/components/shell/list-toolbar";
import { LoginStatus } from "./login-status";
import { UserPanel } from "./user-panel";
import { NewUserPanel } from "./new-user-panel";
import { canManageUsers } from "@/lib/roles";
import { openDialog, closeDialog, Collapse, onDialogCancel, SlideGroup, toast } from "@/lib/motion";

type Message =
  | { ok: "saved" | "detailsSaved" | "resetSent" | "inviteSent" | "turnedOff" | "turnedOn" }
  | { error: keyof Dictionary["users"]["errors"] }
  | null;

const FILTERS: UserFilter[] = ["all", "staff", "clients", "pending", "off"];

export function UsersPage({ users, details }: { users: UserRow[] | null; details: Record<string, Details> }) {
  const { t } = useLanguage();
  const me = useCurrentUser();
  const router = useRouter();
  const [tab, setTab] = useState<"users" | "access">("users");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<UserFilter>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [turningOff, setTurningOff] = useState<UserRow | null>(null);
  const [adding, setAdding] = useState(false);
  const [message, setMessage] = useState<Message>(null);
  const [sending, setSending] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const confirm = useRef<HTMLDialogElement>(null);
  const u = t.users;
  const busy = sending || refreshing;

  if (!users) return <p role="alert" className="text-muted">{u.loadFailed}</p>;

  const shown = filterUsers(users, search, filter);
  const selected = users.find((user) => user.id === selectedId);

  /** Runs one change, shows the result and reloads the list from the database. */
  async function change(request: () => PromiseLike<{ error: { message?: string } | null }>, ok: "saved" | "resetSent" | "inviteSent" | "turnedOff" | "turnedOn") {
    if (busy) return;
    setSending(true);
    setMessage(null);
    try {
      const { error } = await request();
      if (error) setMessage({ error: userError(error) });
      else toast(u[ok]);
      startRefresh(() => router.refresh());
    } catch {
      setMessage({ error: "unknown" });
    }
    setSending(false);
  }

  const setStatus = (user: UserRow, status: UserRow["status"]) =>
    change(
      () => createClient().rpc("admin_set_user_status", { p_user: user.id, p_status: status }),
      status === "active" ? "turnedOn" : "turnedOff",
    );

  function toggle(user: UserRow) {
    if (user.status === "disabled") return void setStatus(user, "active");
    // Turning off asks first.
    setTurningOff(user);
    openDialog(confirm.current);
  }

  const saveRoles = (user: UserRow, roles: Role[]) =>
    change(() => createClient().rpc("admin_set_user_roles", { p_user: user.id, p_roles: roles }), "saved");

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-4">
      <SlideGroup kind="line" active={tab} className="flex gap-7 border-b border-line">
        {(["users", "access"] as const).map((item) => (
          <button
            key={item}
            type="button"
            aria-pressed={tab === item}
            className="-mb-px min-h-11 border-b-2 border-transparent font-bold text-muted aria-pressed:border-btn aria-pressed:text-accent"
            onClick={() => {
              setTab(item);
              setMessage(null);
            }}
          >
            {item === "users" ? u.tabUsers : u.tabAccess}
          </button>
        ))}
      </SlideGroup>

      <Collapse show={message !== null && "error" in message} gap={16}>
        <p role="alert" className="rounded-[10px] bg-soft p-3.5">{message && "error" in message ? u.errors[message.error] : null}</p>
      </Collapse>

      {tab === "access" ? (
        <AccessTable />
      ) : (
        <div className="flex flex-col gap-5">
          {/* The open person shows in a side sheet over the list. */}
          <div className="flex min-w-0 flex-1 flex-col gap-4">
            <ListToolbar
              search={{ value: search, onChange: setSearch, placeholder: u.search }}
              chips={FILTERS.map((key) => ({ key, label: u[key], count: filterUsers(users, search, key).length }))}
              active={filter}
              onPick={setFilter}
              chipsLabel={u.filters}
            >
              {canManageUsers(me.role) ? (
                <button type="button" className="btn btn-compact" onClick={() => { setSelectedId(null); setAdding(true); }}>
                  <Plus aria-hidden className="size-4" />
                  {u.newUser.button}
                </button>
              ) : null}
            </ListToolbar>

            {shown.length === 0 ? (
              <div className="rounded-[14px] border border-line bg-card p-5">
                <p className="font-bold">{u.noMatch}</p>
                <p className="text-muted">{u.noMatchHint}</p>
              </div>
            ) : (
              <div className="overflow-hidden rounded-[14px] border border-line bg-card">
                <table className="w-full table-fixed border-collapse">
                  <thead>
                    <tr className="text-left text-sm text-muted">
                      <th scope="col" className="px-4 py-3">{u.name}</th>
                      <th scope="col" className="hidden w-[34%] px-2 py-3 sm:table-cell">{u.roles}</th>
                      <th scope="col" className="w-[150px] px-2 py-3">{u.login}</th>
                      <th scope="col" className="w-[116px] px-2 py-3">{u.account}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((user) => {
                      const on = user.status === "active";
                      const locked = user.id === me.id || (user.roles.includes("owner") && me.role !== "owner");
                      return (
                        <tr key={user.id} className={`border-t border-line ${user.id === selectedId ? "bg-soft" : ""}`}>
                          <td className="px-4 py-2">
                            <button
                              type="button"
                              className="flex min-h-11 w-full flex-col justify-center text-left"
                              aria-expanded={user.id === selectedId}
                              onClick={() => {
                                setSelectedId(user.id);
                                setMessage(null);
                              }}
                            >
                              <span className="w-full truncate font-bold">
                                {user.display_name}
                                {user.id === me.id ? ` (${u.you})` : ""}
                              </span>
                              <span className="w-full truncate text-sm text-muted">{user.email}</span>
                            </button>
                          </td>
                          <td className="hidden px-2 py-2 sm:table-cell">
                            <span className="flex flex-wrap gap-1.5">
                              {user.roles.map((role) => (
                                <span key={role} className={`rounded-md border px-2 py-0.5 text-xs font-bold ${role === "owner" ? "border-text bg-text text-card" : "border-line bg-bg"}`}>{t.roles[role]}</span>
                              ))}
                            </span>
                          </td>
                          <td className="px-2 py-2">
                            <LoginStatus user={user} />
                          </td>
                          <td className="px-2 py-2">
                            <span className="flex items-center gap-1">
                              <button
                                type="button"
                                role="switch"
                                aria-checked={on}
                                aria-label={`${u.accountOf} ${user.display_name}`}
                                title={user.id === me.id ? u.ownLocked : locked ? u.errors.ownerOnly : undefined}
                                className="switch"
                                disabled={locked || busy}
                                onClick={() => toggle(user)}
                              >
                                <span />
                              </button>
                              <span className="text-sm text-muted">{on ? u.active : u.off}</span>
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {adding ? (
            <NewUserPanel
              onClose={() => setAdding(false)}
              onAdded={(mailSent) => {
                setAdding(false);
                toast(mailSent ? u.newUser.added : u.newUser.addedNoMail);
                startRefresh(() => router.refresh());
              }}
            />
          ) : null}

          {selected ? (
            <UserPanel
              // Starts fresh for another person (a role save keeps the sheet open, no slide in again).
              key={selected.id}
              error={message && "error" in message ? u.errors[message.error] : null}
              user={selected}
              details={details[selected.id] ?? NO_DETAILS}
              busy={busy}
              onClose={() => setSelectedId(null)}
              onSave={(roles) => saveRoles(selected, roles)}
              onDetailsDone={(error) => {
                if (error) setMessage({ error: error === "unknown" ? "unknown" : "notAllowed" });
                else toast(u.detailsSaved);
                if (!error) startRefresh(() => router.refresh());
              }}
              onReset={() =>
                selected.last_sign_in_at
                  ? change(() => createClient().auth.resetPasswordForEmail(selected.email), "resetSent")
                  : change(async () => {
                      const response = await fetch("/api/users/resend-invite", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ email: selected.email }),
                      });
                      return { error: response.ok ? null : { message: "unknown" } };
                    }, "inviteSent")
              }
            />
          ) : null}
        </div>
      )}

      <dialog tabIndex={-1} ref={confirm} className="confirm" aria-labelledby="turn-off-title" onCancel={onDialogCancel}>
        <h3 id="turn-off-title" className="text-xl">{u.offTitle}</h3>
        <p className="font-bold break-words">{turningOff?.display_name}</p>
        <p className="text-muted">{u.offBody}</p>
        <div className="flex justify-end gap-2.5">
          <button type="button" className="btn-ghost" autoFocus onClick={() => closeDialog(confirm.current)}>{u.cancel}</button>
          <button
            type="button"
            className="btn btn-compact"
            onClick={() => {
              confirm.current?.close();
              if (turningOff) void setStatus(turningOff, "disabled");
            }}
          >
            {u.offConfirm}
          </button>
        </div>
      </dialog>
    </div>
  );
}
