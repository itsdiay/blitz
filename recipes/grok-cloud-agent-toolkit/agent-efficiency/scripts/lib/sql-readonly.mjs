const WRITE_RE =
  /\b(INSERT|UPDATE|DELETE|DROP|ALTER|TRUNCATE|CREATE|GRANT|REVOKE|COPY|CALL|DO|VACUUM|CLUSTER|REINDEX|LOCK|COMMENT|SECURITY|SET\s+ROLE|SET\s+SESSION\s+AUTHORIZATION|RESET\s+ROLE|LISTEN|NOTIFY|LOAD|PREPARE|EXECUTE|DECLARE|DISCARD|REFRESH\s+MATERIALIZED|MERGE|INTO)\b/i;

const ALLOW_START = /^(SELECT|WITH|EXPLAIN|SHOW|TABLE|VALUES)\b/i;

export function stripSqlComments(sql) {
  return String(sql || "")
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/--[^\n]*/g, " ");
}

export function splitStatements(sql) {
  return stripSqlComments(sql)
    .split(";")
    .map((part) => part.trim())
    .filter(Boolean);
}

export function assertReadOnlySql(sql) {
  const statements = splitStatements(sql);
  if (!statements.length) {
    throw new Error("SQL is empty.");
  }
  for (const statement of statements) {
    if (WRITE_RE.test(statement)) {
      throw new Error(`Refusing SQL: writes are not allowed (${statement.slice(0, 48)}…).`);
    }
    if (!ALLOW_START.test(statement)) {
      throw new Error(
        `Refusing SQL: only SELECT / WITH / EXPLAIN / SHOW are allowed (${statement.slice(0, 48)}…).`,
      );
    }
  }
  return statements;
}
