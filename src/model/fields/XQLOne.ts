import type { RelationConstructor } from "../types";
import XQLField from "./XQLField";

export type ReferentialAction =
  | "CASCADE"
  | "SET NULL"
  | "RESTRICT"
  | "NO ACTION";

class XQLOne<M = any> extends XQLField<number> {
  declare readonly _relationModel?: M;
  columnName?: string;
  onDeleteAction?: ReferentialAction;
  onUpdateAction?: ReferentialAction;

  constructor(public schema: RelationConstructor<M>) {
    super("one");
    this.index();
  }

  column(name: string) {
    this.columnName = name;
    return this;
  }

  onDelete(action: ReferentialAction) {
    this.onDeleteAction = action;
    return this;
  }

  onUpdate(action: ReferentialAction) {
    this.onUpdateAction = action;
    return this;
  }
}

export default XQLOne;
