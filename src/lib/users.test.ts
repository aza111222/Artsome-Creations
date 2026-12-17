import { describe, expect, it } from "vitest";
import { pickRole } from "./roles";
import { filterUsers, userError, type UserRow } from "./users";

const user = (display_name: string, roles: UserRow["roles"], status: UserRow["status"] = "active"): UserRow => ({
  id: display_name,
  last_sign_in_at: null,
  display_name,
  email: `${display_name.toLowerCase()}@example.com`,
  status,
  created_at: "2026-12-01T00:00:00Z",
  roles,
});

describe("role on sign in", () => {
  it("keeps the role used last time", () => {
    expect(pickRole(["client", "owner"], "client")).toBe("client");
  });

  it("starts with a staff role, and ignores a role that was removed", () => {
    expect(pickRole(["client", "artist"], null)).toBe("artist");
    expect(pickRole(["client", "owner"], "admin")).toBe("owner");
    expect(pickRole([], "owner")).toBeUndefined();
  });
});

describe("user list", () => {
  const users = [user("Sara", ["pm", "client"]), user("Bilal", ["client"]), user("Hina", ["accountant"], "disabled")];
  const names = (rows: UserRow[]) => rows.map((row) => row.display_name);

  it("filters by staff, clients and turned off", () => {
    expect(names(filterUsers(users, "", "staff"))).toEqual(["Sara", "Hina"]);
    expect(names(filterUsers(users, "", "clients"))).toEqual(["Bilal"]);
    expect(names(filterUsers(users, "", "off"))).toEqual(["Hina"]);
  });

  it("searches name and email", () => {
    expect(names(filterUsers(users, " BILAL@ ", "all"))).toEqual(["Bilal"]);
  });

  it("explains database refusals without raw text", () => {
    expect(userError({ message: "last_owner" })).toBe("lastOwner");
    expect(userError({ message: "boom" })).toBe("unknown");
  });
});

describe("login status", () => {
  it("lists people who never signed in under Invite pending, not turned off ones", () => {
    const rows = [
      { ...user("Sara", ["pm"]), last_sign_in_at: "2026-12-10T00:00:00Z" },
      user("Bilal", ["client"]),
      user("Hina", ["accountant"], "disabled"),
    ];
    expect(filterUsers(rows, "", "pending").map((row) => row.display_name)).toEqual(["Bilal"]);
  });
});
