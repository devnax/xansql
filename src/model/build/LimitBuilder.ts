import type { DialectEngine } from "../../dialect/types.js";
import type Model from "../Model.js";
import type { LimitArgs } from "../types.js";
import {
  assertColumnExists,
  isManyField,
  isPlainObject,
} from "./sqlUtils.js";

class LimitBuilder {
  readonly take: number;
  readonly skip: number;
  readonly sql: string;
  readonly relationLimits: Record<string, LimitArgs<any>> = {};

  constructor(
    limit: LimitArgs<any> | undefined,
    model: Model,
    engine: DialectEngine,
  ) {
    const take = limit?.take ?? 0;
    const skip = limit?.skip ?? 0;

    if (!Number.isInteger(take) || take < 0) {
      throw new Error(
        `Invalid limit.take (${take}) in table "${model.table}". Expected a non-negative integer.`,
      );
    }
    if (!Number.isInteger(skip) || skip < 0) {
      throw new Error(
        `Invalid limit.skip (${skip}) in table "${model.table}". Expected a non-negative integer.`,
      );
    }

    if (limit && isPlainObject(limit)) {
      for (const [key, val] of Object.entries(limit)) {
        if (key === "take" || key === "skip" || val === undefined) continue;
        const field = assertColumnExists(model, key, "limit");
        if (!isManyField(field)) {
          throw new Error(
            `Only many-relations can have nested limits in "${model.table}". Invalid key "${key}".`,
          );
        }
        if (!isPlainObject(val)) {
          throw new Error(
            `Invalid limit object for relation "${key}" in "${model.table}".`,
          );
        }
        this.relationLimits[key] = val as LimitArgs<any>;
      }
    }

    this.take = take;
    this.skip = skip;

    if (take > 0) {
      this.sql = skip > 0 ? `LIMIT ${take} OFFSET ${skip}` : `LIMIT ${take}`;
    } else if (skip > 0) {
      if (engine === "sqlite") {
        this.sql = `LIMIT -1 OFFSET ${skip}`;
      } else if (engine === "mysql") {
        this.sql = `LIMIT 18446744073709551615 OFFSET ${skip}`;
      } else {
        this.sql = `OFFSET ${skip}`;
      }
    } else {
      this.sql = "";
    }
  }
}

export default LimitBuilder;
