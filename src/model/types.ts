import type {
  XansqlCacheOption,
  XansqlRealtimeQueryOption,
  XansqlShardKey,
} from "../types.js";
import type Model from "./Model.js";
import type XQLField from "./fields/XQLField.js";
import type XQLID from "./fields/XQLID.js";
import type XQLMany from "./fields/XQLMany.js";
import type XQLOne from "./fields/XQLOne.js";

export type ModelConstructor = new () => Model;
export type RelationConstructor<M = any> = new (...args: any[]) => M;

export type Prettify<T> = { [K in keyof T]: T[K] } & {};

export type InferField<T> = T extends { readonly _valueType: infer U }
  ? U
  : T extends XQLField<infer U>
    ? U
    : never;

export type InferOutputField<T> = T extends { readonly _outputType: infer R }
  ? R
  : InferField<T>;

export type InferSchema<T> = {
  [K in keyof T]: InferField<T[K]>;
};

export type InferOutputSchema<T> = {
  [K in keyof T]: InferOutputField<T[K]>;
};

export type Schema = Record<string, XQLField<any>>;

export type XQLOneLike = Omit<XQLOne<any>, "_valueType">;

// Scalar vs relation helpers
export type IsManyRelation<F> = F extends XQLMany<any> ? true : false;
export type IsOneRelation<F> = F extends XQLOneLike ? true : false;
export type IsRelation<F> = F extends XQLMany<any> | XQLOneLike ? true : false;

export type RelationTargetSchema<F> = F extends { readonly _relationModel?: infer M }
  ? M extends Model
    ? M["schema"]
    : Schema
  : Schema;

export type ScalarKeys<S extends Schema> = {
  [K in keyof S]: S[K] extends XQLMany<any> ? never : K;
}[keyof S] &
  string;

export type InferScalarSchema<S extends Schema> = Prettify<{
  [K in keyof S as S[K] extends XQLMany<any> ? never : K]: InferOutputField<
    S[K]
  >;
}>;

// Order & Limit
export type OrderDirection = "asc" | "desc";

export type OrderArgs<
  S extends Schema,
  Depth extends 1[] = [],
> = Depth["length"] extends 5
  ? Record<string, any>
  : {
      [K in keyof S]?: S[K] extends XQLMany<any> | XQLOneLike
        ? OrderArgs<RelationTargetSchema<S[K]>, [...Depth, 1]>
        : OrderDirection;
    };

export type LimitArgs<
  S extends Schema = Schema,
  Depth extends 1[] = [],
> = Depth["length"] extends 5
  ? { take?: number; skip?: number }
  : {
      take?: number;
      skip?: number;
    } & {
      [K in keyof S as S[K] extends XQLMany<any> ? K : never]?: LimitArgs<
        RelationTargetSchema<S[K]>,
        [...Depth, 1]
      >;
    };

// Where
type ComparableOps<V> = NonNullable<V> extends number | Date
  ? {
      lt?: NonNullable<V>;
      lte?: NonNullable<V>;
      gt?: NonNullable<V>;
      gte?: NonNullable<V>;
      between?: [NonNullable<V>, NonNullable<V>];
    }
  : {};

type StringOps<V> = NonNullable<V> extends string
  ? {
      contains?: string;
      startsWith?: string;
      endsWith?: string;
      mode?: "default" | "insensitive";
    }
  : {};

export type WhereSubCondition<F extends XQLField<any>> = {
  is?: InferField<F> | null;
  not?:
    | InferField<F>
    | null
    | WhereSubCondition<F>
    | WhereSubCondition<F>[];
  in?: readonly NonNullable<InferField<F>>[];
  notIn?: readonly NonNullable<InferField<F>>[];
} & ComparableOps<InferField<F>> &
  StringOps<InferField<F>>;

type WhereLogical<S extends Schema, Depth extends 1[]> = {
  OR?: WhereArgs<S, Depth>;
  AND?: WhereArgs<S, Depth>;
  NOT?: WhereArgs<S, Depth>;
};

export type WhereObject<
  S extends Schema,
  Depth extends 1[] = [],
> = Depth["length"] extends 5
  ? Record<string, any>
  : {
      [K in keyof S]?: S[K] extends XQLMany<any>
        ? WhereArgs<RelationTargetSchema<S[K]>, [...Depth, 1]>
        : S[K] extends XQLOneLike
          ?
              | number
              | null
              | WhereSubCondition<XQLField<number>>
              | WhereObject<RelationTargetSchema<S[K]>, [...Depth, 1]>
              | (
                  | WhereSubCondition<XQLField<number>>
                  | WhereObject<RelationTargetSchema<S[K]>, [...Depth, 1]>
                )[]
          :
              | InferField<S[K]>
              | WhereSubCondition<S[K]>
              | WhereSubCondition<S[K]>[];
    } & WhereLogical<S, Depth>;

export type WhereArgs<S extends Schema, Depth extends 1[] = []> =
  | WhereObject<S, Depth>
  | WhereObject<S, Depth>[];

// Select
export type SelectArgs<
  S extends Schema = Schema,
  Depth extends 1[] = [],
> = Depth["length"] extends 5
  ? Record<string, any>
  : {
      [K in keyof S]?: S[K] extends XQLMany<any> | XQLOneLike
        ? boolean | SelectArgs<RelationTargetSchema<S[K]>, [...Depth, 1]>
        : boolean;
    };

export type FindArgs<
  S extends Schema = Schema,
  Depth extends 1[] = [],
> = Depth["length"] extends 5
  ? Record<string, any>
  : {
      where?: WhereArgs<S, Depth>;
      select?: SelectArgs<S, Depth>;
      distinct?: boolean | ScalarKeys<S>[];
      limit?: LimitArgs<S, Depth>;
      order?: OrderArgs<S, Depth>;
      group?: ScalarKeys<S>[];
      debug?: boolean;
      primary?: boolean;
      cache?: XansqlCacheOption;
      shard?: XansqlShardKey;
      transform?: boolean;
      realtime?: XansqlRealtimeQueryOption<any>;
    };

export type FindOneArgs<S extends Schema = Schema> = Omit<
  FindArgs<S>,
  "limit"
> & {
  limit?: Omit<LimitArgs<S>, "take">;
};

export type FindByIdArgs<S extends Schema = Schema> = Omit<
  FindArgs<S>,
  "where" | "limit"
>;

export type PaginateArgs<S extends Schema = Schema> = Omit<
  FindArgs<S>,
  "limit"
> & {
  page: number;
  perpage?: number;
};

export type ExportFormat = "csv" | "tsv" | "json" | "ndjson" | "sql";

export type ExportArgs<S extends Schema = Schema> = Omit<
  FindArgs<S>,
  "realtime"
> & {
  format?: ExportFormat;
  headers?: Record<string, string>;
  batchSize?: number;
  bom?: boolean;
  delimiter?: string;
  pretty?: boolean;
  filename?: string;
  trigger?: boolean;
};

export type ExportPayload = {
  data: string;
  format: ExportFormat;
  mimeType: string;
  filename: string;
  count: number;
};

export type PaginateResult<
  S extends Schema,
  T extends { select?: any } | undefined = undefined,
> = {
  total: number;
  page: number;
  perpage: number;
  pages: number;
  results: FindResult<S, T>[];
};

// Result inference
type SelectedRelationResult<
  TargetS extends Schema,
  Val,
  Depth extends 1[],
> = Val extends true
  ? InferScalarSchema<TargetS>
  : Val extends SelectArgs<TargetS>
    ? FindResult<TargetS, { select: Val }, Depth>
    : InferScalarSchema<TargetS>;

type TruthySelectKeys<TSelect> = {
  [K in keyof TSelect]: TSelect[K] extends false | undefined | never ? never : K;
}[keyof TSelect];

export type FindResult<
  S extends Schema,
  T extends { select?: any } | undefined = undefined,
  Depth extends 1[] = [],
> = Depth["length"] extends 5
  ? Record<string, any>
  : T extends { select: infer TSelect }
    ? TSelect extends Record<string, any>
      ? [TruthySelectKeys<TSelect>] extends [never]
        ? InferScalarSchema<S>
        : Prettify<{
            [K in keyof TSelect & keyof S as TSelect[K] extends
              | false
              | undefined
              ? never
              : K]: S[K] extends XQLMany<any>
              ? SelectedRelationResult<
                  RelationTargetSchema<S[K]>,
                  TSelect[K],
                  [...Depth, 1]
                >[]
              : S[K] extends XQLOneLike
                ? null extends InferField<S[K]>
                  ? SelectedRelationResult<
                      RelationTargetSchema<S[K]>,
                      TSelect[K],
                      [...Depth, 1]
                    > | null
                  : SelectedRelationResult<
                      RelationTargetSchema<S[K]>,
                      TSelect[K],
                      [...Depth, 1]
                    >
                : InferOutputField<S[K]>;
          }>
      : InferScalarSchema<S>
    : InferScalarSchema<S>;

// Aggregate
export type AggregateFunction = "count" | "sum" | "avg" | "min" | "max";

export type AggregateFieldArgs = {
  [func in AggregateFunction]?: boolean;
};

export type AggregateSelectArgs<S extends Schema> = {
  [K in ScalarKeys<S>]?: AggregateFieldArgs;
};

export type AggregateArgs<S extends Schema = Schema> = {
  where?: WhereArgs<S>;
  select: AggregateSelectArgs<S>;
  group?: ScalarKeys<S>[];
  order?: { [K in ScalarKeys<S>]?: OrderDirection };
  limit?: LimitArgs;
  debug?: boolean;
  primary?: boolean;
  cache?: XansqlCacheOption;
  shard?: XansqlShardKey;
};

type AggregateGroupResult<
  S extends Schema,
  TGroup,
> = TGroup extends readonly (infer K)[]
  ? {
      [P in K & keyof S]: InferField<S[P]>;
    }
  : {};

export type AggregateResult<
  S extends Schema,
  T extends AggregateArgs<S>,
> = Prettify<
  AggregateGroupResult<S, T["group"]> & {
    [Col in keyof T["select"] & string as T["select"][Col] extends Record<
      string,
      any
    >
      ? {
          [Fn in keyof T["select"][Col] & string]: T["select"][Col][Fn] extends true
            ? `${Fn}_${Col}`
            : never;
        }[keyof T["select"][Col] & string]
      : never]: number | null;
  }
>;

// Create
type IsOptionalOnCreate<F> = F extends XQLID
  ? true
  : F extends XQLMany<any>
    ? true
    : F extends { readonly _optionalCreate?: true }
      ? true
      : null extends InferField<F>
        ? true
        : false;

type RelationManyBackRef<F> = F extends XQLMany<any, infer K> ? K : never;

type NestedCreateInput<F, Depth extends 1[]> = Omit<
  CreateDataInput<RelationTargetSchema<F>, [...Depth, 1]>,
  RelationManyBackRef<F>
>;

type CreateFieldValue<F, Depth extends 1[]> = F extends XQLMany<any, any>
  ? Depth["length"] extends 5
    ? Record<string, any> | Record<string, any>[]
    : NestedCreateInput<F, Depth> | NestedCreateInput<F, Depth>[]
  : InferField<F>;

export type CreateDataInput<
  S extends Schema,
  Depth extends 1[] = [],
> = Depth["length"] extends 5
  ? Record<string, any>
  : Prettify<
      {
        [K in keyof S as IsOptionalOnCreate<S[K]> extends true
          ? never
          : K]: CreateFieldValue<S[K], Depth>;
      } & {
        [K in keyof S as IsOptionalOnCreate<S[K]> extends true
          ? K
          : never]?: CreateFieldValue<S[K], Depth>;
      }
    >;

export type CreateArgs<S extends Schema = Schema> = {
  data: CreateDataInput<S> | CreateDataInput<S>[];
  select?: SelectArgs<S>;
  transaction?: boolean;
  debug?: boolean;
  shard?: XansqlShardKey;
  transform?: boolean;
};

// Update
export type UpdateManyArgs<
  S extends Schema,
  Depth extends 1[] = [],
> = {
  data: UpdateDataInput<S, Depth>;
  where?: WhereArgs<S, Depth>;
};

export type UpdateDataInput<
  S extends Schema,
  Depth extends 1[] = [],
> = Depth["length"] extends 5
  ? Record<string, any>
  : Prettify<{
      [K in keyof S as S[K] extends XQLID ? never : K]?: S[K] extends XQLMany<any>
        ? UpdateManyArgs<RelationTargetSchema<S[K]>, [...Depth, 1]>
        : InferField<S[K]>;
    }>;

export type UpdateArgs<S extends Schema = Schema> = {
  data: UpdateDataInput<S>;
  where: WhereArgs<S>;
  select?: SelectArgs<S>;
  transaction?: boolean;
  debug?: boolean;
  shard?: XansqlShardKey;
  transform?: boolean;
};

// Delete
export type DeleteArgs<S extends Schema = Schema> = {
  where: WhereArgs<S>;
  select?: SelectArgs<S>;
  transaction?: boolean;
  debug?: boolean;
  shard?: XansqlShardKey;
  transform?: boolean;
};

export type CreateData<M extends Model> = CreateDataInput<M["schema"]>;
