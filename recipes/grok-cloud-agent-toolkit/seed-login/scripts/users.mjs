/** Local-only fixture identities. Do not print the password. */

export const LOCAL_FIXTURE_PASSWORD = "local-dev-only";

export const DEFAULT_USERS = {
  admin: {
    key: "admin",
    email: "admin@local.test",
    role: "admin",
    firstName: "Ada",
    lastName: "Admin",
  },
  member: {
    key: "member",
    email: "member@local.test",
    role: "member",
    firstName: "Morgan",
    lastName: "Member",
  },
  viewer: {
    key: "viewer",
    email: "viewer@local.test",
    role: "viewer",
    firstName: "Vic",
    lastName: "Viewer",
  },
};

export function usersFromConfig(config) {
  const rows = config?.roles?.length ? config.roles : Object.values(DEFAULT_USERS);
  const out = {};
  for (const row of rows) {
    out[row.key] = { ...DEFAULT_USERS[row.key], ...row };
  }
  return out;
}

export function userByKey(config, key) {
  const users = usersFromConfig(config);
  const row = users[key];
  if (!row) {
    throw new Error(`Unknown local user "${key}". Use ${Object.keys(users).join(", ") || "admin"}.`);
  }
  return row;
}

export function fixturePassword() {
  return process.env.LOCAL_FIXTURE_PASSWORD || LOCAL_FIXTURE_PASSWORD;
}
