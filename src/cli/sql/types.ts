import type { XQLFieldKind } from "../../model/fields/XQLField.js";
import type { ReferentialAction } from "../../model/fields/XQLOne.js";

export type ForeignKeyReference = {
  table: string;
  column: string;
  onDelete?: ReferentialAction;
  onUpdate?: ReferentialAction;
};

export type ColumnSnapshot = {
  kind: XQLFieldKind;
  nullable: boolean;
  unique: boolean;
  indexed: boolean;
  hasDefault: boolean;
  defaultValue?: unknown;
  primary?: boolean;
  length?: number;
  precision?: number;
  scale?: number;
  numericMode?: "int" | "float" | "decimal";
  defaultNow?: boolean;
  onUpdate?: boolean;
  enumValues?: readonly string[];
  references?: ForeignKeyReference;
};

export type SchemaSnapshot = Record<string, Record<string, ColumnSnapshot>>;
