export type SqlAction =
  | "SELECT"
  | "INSERT"
  | "UPDATE"
  | "DELETE"
  | "DROP"
  | "ALTER"
  | "CREATE"
  | "TRUNCATE"
  | "REPLACE"
  | "PRAGMA"
  | "UNKNOWN";

export type ParsedSqlMeta = {
  action: SqlAction;
  table: string | null;
};

export function splitSqlStatements(sql: string): string[] {
  const statements: string[] = [];
  let current = "";
  let inSingle = false;
  let inDouble = false;
  let inBacktick = false;
  let inLineComment = false;

  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    const next = sql[i + 1];

    if (inLineComment) {
      if (ch === "\n") inLineComment = false;
      continue;
    }

    if (!inSingle && !inDouble && !inBacktick && ch === "-" && next === "-") {
      inLineComment = true;
      i++;
      continue;
    }

    if (ch === "'" && !inDouble && !inBacktick) {
      if (inSingle && next === "'") {
        current += "''";
        i++;
        continue;
      }
      inSingle = !inSingle;
    } else if (ch === '"' && !inSingle && !inBacktick) {
      inDouble = !inDouble;
    } else if (ch === "`" && !inSingle && !inDouble) {
      inBacktick = !inBacktick;
    }

    if (ch === ";" && !inSingle && !inDouble && !inBacktick) {
      const trimmed = current.trim();
      if (trimmed) statements.push(trimmed);
      current = "";
      continue;
    }

    current += ch;
  }

  const tail = current.trim();
  if (tail) statements.push(tail);
  return statements;
}

const IDENT = `([\`"\\[]?)([A-Za-z0-9_.-]+)\\1`;

export function parseSqlMeta(sql: string): ParsedSqlMeta {
  const normalized = sql.trim().replace(/\s+/g, " ");
  const verbMatch = normalized.match(
    /^(SELECT|INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|TRUNCATE|REPLACE|PRAGMA|WITH)\b/i,
  );

  let action: SqlAction = "UNKNOWN";
  if (verbMatch) {
    const verb = verbMatch[1].toUpperCase();
    action = verb === "WITH" ? "SELECT" : (verb as SqlAction);
  }

  let table: string | null = null;
  if (action === "SELECT") {
    const match = /\bFROM\s+([`"\[]?)([A-Za-z0-9_.-]+)\1/i.exec(normalized);
    if (match && match[2] !== "(") {
      table = match[2];
    } else {
      const inner = /\(\s*SELECT[\s\S]+?\bFROM\s+([`"\[]?)([A-Za-z0-9_.-]+)\1/i.exec(
        normalized,
      );
      table = inner ? inner[2] : null;
    }
  } else if (action === "INSERT" || action === "REPLACE") {
    const match = new RegExp(`\\bINTO\\s+${IDENT}`, "i").exec(normalized);
    table = match ? match[2] : null;
  } else if (action === "UPDATE") {
    const match = new RegExp(`^UPDATE\\s+${IDENT}`, "i").exec(normalized);
    table = match ? match[2] : null;
  } else if (action === "DELETE") {
    const match = new RegExp(`\\bFROM\\s+${IDENT}`, "i").exec(normalized);
    table = match ? match[2] : null;
  } else if (
    action === "CREATE" ||
    action === "DROP" ||
    action === "ALTER" ||
    action === "TRUNCATE"
  ) {
    const match = new RegExp(`\\b${action}\\s+TABLE\\s+(?:IF\\s+(?:NOT\\s+)?EXISTS\\s+)?${IDENT}`, "i").exec(
      normalized,
    );
    table = match ? match[2] : null;
  }

  return { action, table };
}
