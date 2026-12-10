import type { DialectEngine } from "../../dialect/types.js";
import type Model from "../../model/Model.js";
import type XQLField from "../../model/fields/XQLField.js";
import type { XQLFieldMeta } from "../../model/fields/XQLField.js";
import type XQLOne from "../../model/fields/XQLOne.js";
import { splitSqlStatements } from "../../utils/sqlParser.js";
import {
  columnDefinitionSql,
  createIndexSql,
  foreignKeyConstraintSql,
  formatDefaultLiteral,
  formatReferencesClause,
  quoteIdent,
  resolveColumnType,
} from "./dialectTypes.js";
import type {
  ColumnSnapshot,
  ForeignKeyReference,
  SchemaSnapshot,
} from "./types.js";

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
  createTableName = table,
): string[] {
  const colDefs: string[] = [];
  const fkConstraints: string[] = [];
  const indexStatements: string[] = [];

  for (const [colName, meta] of Object.entries(columns)) {
    colDefs.push(columnDefinitionSql(colName, meta, engine));

    if (meta.references) {
      fkConstraints.push(
        foreignKeyConstraintSql(createTableName, colName, meta.references, engine),
      );
    }

    if (meta.indexed && !meta.unique && meta.kind !== "id") {
      if (engine === "mysql") {
        colDefs.push(
          `INDEX ${quoteIdent(`idx_${createTableName}_${colName}`, engine)} (${quoteIdent(colName, engine)})`,
        );
      } else {
        indexStatements.push(createIndexSql(createTableName, colName, engine));
      }
    }
  }

  const body = [...colDefs, ...fkConstraints];
  const createSql = `CREATE TABLE IF NOT EXISTS ${quoteIdent(createTableName, engine)} (\n  ${body.join(",\n  ")}\n);`;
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

function dropIndexStatement(
  table: string,
  colName: string,
  engine: DialectEngine,
): string {
  const indexName = `idx_${table}_${colName}`;
  return engine === "mysql"
    ? `DROP INDEX ${quoteIdent(indexName, engine)} ON ${quoteIdent(table, engine)};`
    : `DROP INDEX IF EXISTS ${quoteIdent(indexName, engine)};`;
}

function dropColumnStatements(
  table: string,
  colName: string,
  meta: ColumnSnapshot,
  engine: DialectEngine,
): string[] {
  const statements: string[] = [];

  if (meta.indexed && !meta.unique && meta.kind !== "id") {
    statements.push(dropIndexStatement(table, colName, engine));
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

function normalizeColForCompare(
  meta: ColumnSnapshot,
  ignoreIndexed = false,
): string {
  return JSON.stringify({
    kind: meta.kind,
    nullable: meta.nullable,
    unique: meta.unique,
    indexed: ignoreIndexed ? false : meta.indexed,
    hasDefault: meta.hasDefault,
    defaultValue: meta.defaultValue ?? null,
    primary: meta.primary ?? false,
    length: meta.length ?? null,
    precision: meta.precision ?? null,
    scale: meta.scale ?? null,
    numericMode: meta.numericMode ?? null,
    defaultNow: meta.defaultNow ?? false,
    onUpdate: meta.onUpdate ?? false,
    enumValues: meta.enumValues ?? null,
    references: meta.references ?? null,
  });
}

function columnSnapshotsDiffer(a: ColumnSnapshot, b: ColumnSnapshot): boolean {
  return normalizeColForCompare(a) !== normalizeColForCompare(b);
}

function columnDefinitionChangedBeyondIndex(
  a: ColumnSnapshot,
  b: ColumnSnapshot,
): boolean {
  return normalizeColForCompare(a, true) !== normalizeColForCompare(b, true);
}

function sqliteRebuildTableStatements(
  table: string,
  prevCols: Record<string, ColumnSnapshot>,
  nextCols: Record<string, ColumnSnapshot>,
): string[] {
  const tempTable = `_xan_tmp_${table}`;
  const colDefs: string[] = [];
  const fkConstraints: string[] = [];
  const indexStatements: string[] = [];

  for (const [colName, meta] of Object.entries(nextCols)) {
    colDefs.push(columnDefinitionSql(colName, meta, "sqlite"));
    if (meta.references) {
      fkConstraints.push(
        foreignKeyConstraintSql(table, colName, meta.references, "sqlite"),
      );
    }
    if (meta.indexed && !meta.unique && meta.kind !== "id") {
      indexStatements.push(createIndexSql(table, colName, "sqlite"));
    }
  }

  const body = [...colDefs, ...fkConstraints];
  const statements: string[] = [
    `DROP TABLE IF EXISTS ${quoteIdent(tempTable, "sqlite")};`,
    `CREATE TABLE ${quoteIdent(tempTable, "sqlite")} (\n  ${body.join(",\n  ")}\n);`,
  ];

  const commonCols = Object.keys(prevCols).filter((col) => col in nextCols);
  if (commonCols.length > 0) {
    const colList = commonCols.map((c) => quoteIdent(c, "sqlite")).join(", ");
    statements.push(
      `INSERT INTO ${quoteIdent(tempTable, "sqlite")} (${colList}) SELECT ${colList} FROM ${quoteIdent(table, "sqlite")};`,
    );
  }

  statements.push(`DROP TABLE ${quoteIdent(table, "sqlite")};`);
  statements.push(
    `ALTER TABLE ${quoteIdent(tempTable, "sqlite")} RENAME TO ${quoteIdent(table, "sqlite")};`,
  );
  statements.push(...indexStatements);
  return statements;
}

function alterColumnStatements(
  table: string,
  colName: string,
  prevMeta: ColumnSnapshot,
  nextMeta: ColumnSnapshot,
  engine: DialectEngine,
): string[] {
  if (prevMeta.kind === "id" || nextMeta.kind === "id") {
    return [];
  }

  const statements: string[] = [];
  const tableIdent = quoteIdent(table, engine);
  const colIdent = quoteIdent(colName, engine);

  // Index-only change works uniformly without modifying column definition
  if (!columnDefinitionChangedBeyondIndex(prevMeta, nextMeta)) {
    if (prevMeta.indexed && !prevMeta.unique && (!nextMeta.indexed || nextMeta.unique)) {
      statements.push(dropIndexStatement(table, colName, engine));
    } else if ((!prevMeta.indexed || prevMeta.unique) && nextMeta.indexed && !nextMeta.unique) {
      statements.push(createIndexSql(table, colName, engine));
    }
    return statements;
  }

  if (engine === "mysql") {
    if (prevMeta.indexed && !prevMeta.unique && (!nextMeta.indexed || nextMeta.unique)) {
      statements.push(dropIndexStatement(table, colName, engine));
    }
    if (
      prevMeta.references &&
      JSON.stringify(prevMeta.references) !== JSON.stringify(nextMeta.references)
    ) {
      statements.push(
        `ALTER TABLE ${tableIdent} DROP FOREIGN KEY ${quoteIdent(`fk_${table}_${colName}`, engine)};`,
      );
    }
    if (prevMeta.unique && !nextMeta.unique) {
      statements.push(`ALTER TABLE ${tableIdent} DROP INDEX ${colIdent};`);
    }

    const modifyMeta: ColumnSnapshot = prevMeta.unique
      ? { ...nextMeta, unique: false }
      : nextMeta;
    statements.push(
      `ALTER TABLE ${tableIdent} MODIFY COLUMN ${columnDefinitionSql(colName, modifyMeta, "mysql")};`,
    );

    if (
      nextMeta.references &&
      JSON.stringify(prevMeta.references) !== JSON.stringify(nextMeta.references)
    ) {
      statements.push(
        `ALTER TABLE ${tableIdent} ADD ${foreignKeyConstraintSql(table, colName, nextMeta.references, "mysql")};`,
      );
    }
    if ((!prevMeta.indexed || prevMeta.unique) && nextMeta.indexed && !nextMeta.unique) {
      statements.push(createIndexSql(table, colName, engine));
    }
    return statements;
  }

  if (engine === "postgres") {
    if (
      prevMeta.references &&
      JSON.stringify(prevMeta.references) !== JSON.stringify(nextMeta.references)
    ) {
      statements.push(
        `ALTER TABLE ${tableIdent} DROP CONSTRAINT IF EXISTS ${quoteIdent(`fk_${table}_${colName}`, engine)};`,
      );
    }
    if (prevMeta.unique && !nextMeta.unique) {
      statements.push(
        `ALTER TABLE ${tableIdent} DROP CONSTRAINT IF EXISTS ${quoteIdent(`${table}_${colName}_key`, engine)};`,
      );
      statements.push(
        `ALTER TABLE ${tableIdent} DROP CONSTRAINT IF EXISTS ${quoteIdent(`uq_${table}_${colName}`, engine)};`,
      );
    }

    const prevType = resolveColumnType(prevMeta, "postgres");
    const nextType = resolveColumnType(nextMeta, "postgres");
    if (prevType !== nextType) {
      statements.push(
        `ALTER TABLE ${tableIdent} ALTER COLUMN ${colIdent} TYPE ${nextType};`,
      );
    }

    if (prevMeta.nullable !== nextMeta.nullable) {
      statements.push(
        `ALTER TABLE ${tableIdent} ALTER COLUMN ${colIdent} ${nextMeta.nullable ? "DROP NOT NULL" : "SET NOT NULL"};`,
      );
    }

    const defaultChanged =
      Boolean(prevMeta.defaultNow) !== Boolean(nextMeta.defaultNow) ||
      prevMeta.hasDefault !== nextMeta.hasDefault ||
      JSON.stringify(prevMeta.defaultValue ?? null) !==
        JSON.stringify(nextMeta.defaultValue ?? null);

    if (defaultChanged) {
      if (nextMeta.defaultNow) {
        statements.push(
          `ALTER TABLE ${tableIdent} ALTER COLUMN ${colIdent} SET DEFAULT CURRENT_TIMESTAMP;`,
        );
      } else if (nextMeta.hasDefault) {
        const lit = formatDefaultLiteral(nextMeta.defaultValue, "postgres");
        if (lit !== null) {
          statements.push(
            `ALTER TABLE ${tableIdent} ALTER COLUMN ${colIdent} SET DEFAULT ${lit};`,
          );
        } else {
          statements.push(
            `ALTER TABLE ${tableIdent} ALTER COLUMN ${colIdent} DROP DEFAULT;`,
          );
        }
      } else {
        statements.push(
          `ALTER TABLE ${tableIdent} ALTER COLUMN ${colIdent} DROP DEFAULT;`,
        );
      }
    }

    if (!prevMeta.unique && nextMeta.unique) {
      statements.push(
        `ALTER TABLE ${tableIdent} ADD CONSTRAINT ${quoteIdent(`uq_${table}_${colName}`, engine)} UNIQUE (${colIdent});`,
      );
    }
    if (
      nextMeta.references &&
      JSON.stringify(prevMeta.references) !== JSON.stringify(nextMeta.references)
    ) {
      statements.push(
        `ALTER TABLE ${tableIdent} ADD ${foreignKeyConstraintSql(table, colName, nextMeta.references, "postgres")};`,
      );
    }
    if (prevMeta.indexed && !prevMeta.unique && (!nextMeta.indexed || nextMeta.unique)) {
      statements.push(dropIndexStatement(table, colName, engine));
    } else if ((!prevMeta.indexed || prevMeta.unique) && nextMeta.indexed && !nextMeta.unique) {
      statements.push(createIndexSql(table, colName, engine));
    }
    return statements;
  }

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
  const orderedNextTables = sortTablesByDependency(Object.keys(next), next);
  const droppedTables = Object.keys(prev).filter((t) => !(t in next));
  const up: string[] = [];
  const downPerTable: string[][] = [];

  // Drop removed tables first (reverse dependency order)
  if (droppedTables.length > 0) {
    up.push(...dropTablesStatements(droppedTables, prev, engine));
    const recreateOrder = sortTablesByDependency(droppedTables, prev);
    for (const dropped of recreateOrder) {
      downPerTable.push(createTableStatements(dropped, prev[dropped], engine));
    }
  }

  for (const table of orderedNextTables) {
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

    const needsSqliteRebuild =
      engine === "sqlite" &&
      Object.entries(columns).some(([colName, meta]) => {
        const prevMeta = prevTable[colName];
        return (
          prevMeta &&
          prevMeta.kind !== "id" &&
          meta.kind !== "id" &&
          columnDefinitionChangedBeyondIndex(prevMeta, meta)
        );
      });

    if (needsSqliteRebuild) {
      up.push(...sqliteRebuildTableStatements(table, prevTable, columns));
      downPerTable.push(
        sqliteRebuildTableStatements(table, columns, prevTable),
      );
      continue;
    }

    const tableDown: string[] = [];
    for (const [colName, meta] of Object.entries(columns)) {
      const prevMeta = prevTable[colName];
      if (!prevMeta) {
        up.push(...addColumnStatements(table, colName, meta, engine));
        tableDown.push(...dropColumnStatements(table, colName, meta, engine));
      } else if (columnSnapshotsDiffer(prevMeta, meta)) {
        up.push(...alterColumnStatements(table, colName, prevMeta, meta, engine));
        tableDown.push(
          ...alterColumnStatements(table, colName, meta, prevMeta, engine),
        );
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
