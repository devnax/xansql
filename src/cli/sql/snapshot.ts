import type { DialectEngine } from "../../dialect/types";
import type Model from "../../model/Model";
import type XQLField from "../../model/fields/XQLField";
import type { XQLFieldMeta } from "../../model/fields/XQLField";
import type XQLOne from "../../model/fields/XQLOne";
import { splitSqlStatements } from "../../utils/sqlParser";
import {
  columnDefinitionSql,
  createIndexSql,
  foreignKeyConstraintSql,
  formatReferencesClause,
  quoteIdent,
} from "./dialectTypes";
import type {
  ColumnSnapshot,
  ForeignKeyReference,
  SchemaSnapshot,
} from "./types";

function findPrimaryKeyColumn(model: Model): string {
  for (const [col, field] of Object.entries(model.schema)) {
    const meta = (field as XQLField<any>).meta;
    if (meta?.primary || meta?.kind === "id") return col;
  }
  return "id";
}

function resolveForeignKey(
  field: XQLOne,
  models: ReadonlyMap<string, Model>,
  tablePrefix?: string,
): ForeignKeyReference {
  let targetModel: Model | undefined;
  for (const registered of models.values()) {
    if (registered.constructor === field.schema) {
      targetModel = registered;
      break;
    }
  }

  let targetTable: string;
  let targetColumn: string;

  if (targetModel) {
    targetTable = targetModel.table;
    targetColumn = findPrimaryKeyColumn(targetModel);
  } else {
    const instance = new (field.schema as new () => Model)();
    targetTable = tablePrefix
      ? `${tablePrefix}${instance.table}`
      : instance.table;
    targetColumn = findPrimaryKeyColumn(instance);
  }

  return {
    table: targetTable,
    column: targetColumn,
    onDelete: field.onDeleteAction ?? (field.meta.nullable ? "SET NULL" : "CASCADE"),
    onUpdate: field.onUpdateAction ?? "CASCADE",
  };
}

export function sortTablesByDependency(
  tables: string[],
  snapshot: SchemaSnapshot,
): string[] {
  const tableSet = new Set(tables);
  const visited = new Set<string>();
  const visiting = new Set<string>();
  const ordered: string[] = [];

  const visit = (table: string) => {
    if (visited.has(table) || visiting.has(table)) return;
    visiting.add(table);

    const columns = snapshot[table] ?? {};
    for (const meta of Object.values(columns)) {
      const refTable = meta.references?.table;
      if (refTable && refTable !== table && tableSet.has(refTable)) {
        visit(refTable);
      }
    }

    visiting.delete(table);
    visited.add(table);
    ordered.push(table);
  };

  for (const table of tables) {
    visit(table);
  }

  return ordered;
}

export function snapshotFromModels(
  models: ReadonlyMap<string, Model>,
  tablePrefix?: string,
): SchemaSnapshot {
  const snapshot: SchemaSnapshot = {};

  for (const [table, model] of models.entries()) {
    const columns: Record<string, ColumnSnapshot> = {};
    for (const [col, field] of Object.entries(model.schema)) {
      const meta: XQLFieldMeta<any> = (field as XQLField<any>).meta;
      if (!meta || meta.kind === "many") continue;

      const references =
        meta.kind === "one"
          ? resolveForeignKey(field as unknown as XQLOne, models, tablePrefix)
          : undefined;

      columns[col] = {
        kind: meta.kind,
        nullable: meta.nullable,
        unique: meta.unique,
        indexed: meta.indexed,
        hasDefault: meta.hasDefault,
        defaultValue:
          typeof meta.defaultValue === "function"
            ? undefined
            : meta.defaultValue,
        primary: meta.primary,
        length: meta.length,
        precision: meta.precision,
        scale: meta.scale,
        numericMode: meta.numericMode,
        defaultNow: meta.defaultNow,
        onUpdate: meta.onUpdate,
        enumValues: meta.enumValues ? [...meta.enumValues] : undefined,
        references,
      };
    }
    snapshot[table] = columns;
  }

  return snapshot;
}

export function createTableStatements(
  table: string,
  columns: Record<string, ColumnSnapshot>,
  engine: DialectEngine,
): string[] {
  const colDefs: string[] = [];
  const fkConstraints: string[] = [];
  const indexStatements: string[] = [];

  for (const [colName, meta] of Object.entries(columns)) {
    colDefs.push(columnDefinitionSql(colName, meta, engine));

    if (meta.references) {
      fkConstraints.push(
        foreignKeyConstraintSql(table, colName, meta.references, engine),
      );
    }

    if (meta.indexed && !meta.unique && meta.kind !== "id") {
      if (engine === "mysql") {
        colDefs.push(
          `INDEX ${quoteIdent(`idx_${table}_${colName}`, engine)} (${quoteIdent(colName, engine)})`,
        );
      } else {
        indexStatements.push(createIndexSql(table, colName, engine));
      }
    }
  }

  const body = [...colDefs, ...fkConstraints];
  const createSql = `CREATE TABLE IF NOT EXISTS ${quoteIdent(table, engine)} (\n  ${body.join(",\n  ")}\n);`;
  return [createSql, ...indexStatements];
}

function addColumnStatements(
  table: string,
  colName: string,
  meta: ColumnSnapshot,
  engine: DialectEngine,
): string[] {
  const statements: string[] = [];
  const def = columnDefinitionSql(colName, meta, engine);

  if (meta.references && engine === "sqlite") {
    statements.push(
      `ALTER TABLE ${quoteIdent(table, engine)} ADD COLUMN ${def} ${formatReferencesClause(meta.references, engine)};`,
    );
  } else {
    statements.push(
      `ALTER TABLE ${quoteIdent(table, engine)} ADD COLUMN ${def};`,
    );
    if (meta.references) {
      statements.push(
        `ALTER TABLE ${quoteIdent(table, engine)} ADD ${foreignKeyConstraintSql(table, colName, meta.references, engine)};`,
      );
    }
  }

  if (meta.indexed && !meta.unique && meta.kind !== "id") {
    statements.push(createIndexSql(table, colName, engine));
  }

  return statements;
}

function dropColumnStatements(
  table: string,
  colName: string,
  meta: ColumnSnapshot,
  engine: DialectEngine,
): string[] {
  const statements: string[] = [];

  if (meta.indexed && !meta.unique && meta.kind !== "id") {
    const indexName = `idx_${table}_${colName}`;
    statements.push(
      engine === "mysql"
        ? `DROP INDEX ${quoteIdent(indexName, engine)} ON ${quoteIdent(table, engine)};`
        : `DROP INDEX IF EXISTS ${quoteIdent(indexName, engine)};`,
    );
  }

  if (meta.references && engine !== "sqlite") {
    const fkName = `fk_${table}_${colName}`;
    statements.push(
      engine === "mysql"
        ? `ALTER TABLE ${quoteIdent(table, engine)} DROP FOREIGN KEY ${quoteIdent(fkName, engine)};`
        : `ALTER TABLE ${quoteIdent(table, engine)} DROP CONSTRAINT IF EXISTS ${quoteIdent(fkName, engine)};`,
    );
  }

  statements.push(
    `ALTER TABLE ${quoteIdent(table, engine)} DROP COLUMN ${quoteIdent(colName, engine)};`,
  );

  return statements;
}

export function generatePushSql(
  models: ReadonlyMap<string, Model>,
  engine: DialectEngine,
  tablePrefix?: string,
  existingTables?: ReadonlyMap<string, ReadonlySet<string>>,
): string[] {
  const snapshot = snapshotFromModels(models, tablePrefix);
  const orderedTables = sortTablesByDependency(
    Object.keys(snapshot),
    snapshot,
  );
  const statements: string[] = [];

  for (const table of orderedTables) {
    const existingCols = existingTables?.get(table);
    if (!existingCols) {
      statements.push(...createTableStatements(table, snapshot[table], engine));
      continue;
    }

    for (const [colName, meta] of Object.entries(snapshot[table])) {
      if (!existingCols.has(colName)) {
        statements.push(...addColumnStatements(table, colName, meta, engine));
      }
    }
  }

  return statements;
}

export function diffSnapshotsWithDown(
  prev: SchemaSnapshot,
  next: SchemaSnapshot,
  engine: DialectEngine,
): { up: string[]; down: string[] } {
  const orderedTables = sortTablesByDependency(Object.keys(next), next);
  const up: string[] = [];
  const downPerTable: string[][] = [];

  for (const table of orderedTables) {
    const columns = next[table];
    const prevTable = prev[table];
    if (!prevTable) {
      up.push(...createTableStatements(table, columns, engine));
      const suffix = engine === "postgres" ? " CASCADE" : "";
      downPerTable.push([
        `DROP TABLE IF EXISTS ${quoteIdent(table, engine)}${suffix};`,
      ]);
      continue;
    }

    const tableDown: string[] = [];
    for (const [colName, meta] of Object.entries(columns)) {
      if (!prevTable[colName]) {
        up.push(...addColumnStatements(table, colName, meta, engine));
        tableDown.push(...dropColumnStatements(table, colName, meta, engine));
      }
    }
    for (const [colName, prevMeta] of Object.entries(prevTable)) {
      if (!columns[colName]) {
        up.push(...dropColumnStatements(table, colName, prevMeta, engine));
        tableDown.push(...addColumnStatements(table, colName, prevMeta, engine));
      }
    }
    if (tableDown.length > 0) {
      downPerTable.push(tableDown);
    }
  }

  const down = downPerTable.reverse().flat();
  return { up, down };
}

export function diffSnapshots(
  prev: SchemaSnapshot,
  next: SchemaSnapshot,
  engine: DialectEngine,
): string[] {
  return diffSnapshotsWithDown(prev, next, engine).up;
}

export function parseMigrationSections(sql: string): {
  up: string;
  down: string | null;
} {
  const upMarker = /^--\s*up\s*$/im;
  const downMarker = /^--\s*down\s*$/im;
  const upMatch = upMarker.exec(sql);
  const downMatch = downMarker.exec(sql);

  if (!upMatch && !downMatch) {
    return { up: sql, down: null };
  }

  if (upMatch && downMatch) {
    if (upMatch.index < downMatch.index) {
      return {
        up: sql.slice(upMatch.index + upMatch[0].length, downMatch.index).trim(),
        down: sql.slice(downMatch.index + downMatch[0].length).trim(),
      };
    }
    return {
      down: sql.slice(downMatch.index + downMatch[0].length, upMatch.index).trim(),
      up: sql.slice(upMatch.index + upMatch[0].length).trim(),
    };
  }

  if (upMatch) {
    return {
      up: sql.slice(upMatch.index + upMatch[0].length).trim(),
      down: null,
    };
  }

  return {
    up: sql.slice(0, downMatch!.index).trim(),
    down: sql.slice(downMatch!.index + downMatch![0].length).trim(),
  };
}

export function inferFallbackDownSql(
  upSql: string,
  engine: DialectEngine,
): string[] {
  const tables: string[] = [];
  const regex = /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?(?:["`]?([a-zA-Z0-9_]+)["`]?)/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(upSql)) !== null) {
    tables.push(match[1]);
  }
  const suffix = engine === "postgres" ? " CASCADE" : "";
  return tables
    .reverse()
    .map((t) => `DROP TABLE IF EXISTS ${quoteIdent(t, engine)}${suffix};`);
}

export function dropTablesStatements(
  tables: string[],
  snapshot: SchemaSnapshot,
  engine: DialectEngine,
): string[] {
  const uniqueTables = [...new Set(tables)];
  const dropOrder = sortTablesByDependency(uniqueTables, snapshot).reverse();
  const suffix = engine === "postgres" ? " CASCADE" : "";
  return dropOrder.map(
    (table) => `DROP TABLE IF EXISTS ${quoteIdent(table, engine)}${suffix};`,
  );
}

export { splitSqlStatements };
