import type { RelationConstructor } from "../types.js";
import XQLField from "./XQLField.js";

export type ReferentialAction =
  | "CASCADE"
  | "SET NULL"
  | "RESTRICT"
  | "NO ACTION";

class XQLOne<M = any> extends XQLField<number> {
  declare readonly _relationModel?: M;
  onDeleteAction?: ReferentialAction;
  onUpdateAction?: ReferentialAction;

  constructor(public schema: RelationConstructor<M>) {
    super("one");
    this.index();
  }

  onDelete<Self extends Omit<XQLOne<any>, "_valueType">>(
    this: Self,
    action: ReferentialAction,
  ): Self {
    (this as unknown as XQLOne<any>).onDeleteAction = action;
    return this;
  }

  onUpdate<Self extends Omit<XQLOne<any>, "_valueType">>(
    this: Self,
    action: ReferentialAction,
  ): Self {
    (this as unknown as XQLOne<any>).onUpdateAction = action;
    return this;
  }
}

export default XQLOne;
