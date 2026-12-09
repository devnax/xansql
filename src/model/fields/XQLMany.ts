import type { RelationConstructor } from "../types";
import XQLField from "./XQLField";

class XQLMany<M = any, K extends string = string> extends XQLField<number> {
  declare readonly _relationModel?: M;
  declare readonly _relationColumn?: K;

  constructor(
    public schema: RelationConstructor<M>,
    public columnName: K,
  ) {
    super("many");
  }
}

export default XQLMany;
