import { XansqlError, formatFieldLabel } from "../../XansqlError.js";

export const SUBSCRIBE = Symbol("subscribe");
export const TRANSFORM = Symbol("transform");

export type XQLFieldKind =
  | "id"
  | "string"
  | "number"
  | "boolean"
  | "date"
  | "enum"
  | "json"
  | "binary"
  | "file"
  | "object"
  | "record"
  | "union"
  | "tuple"
  | "array"
  | "one"
  | "many";

export type XQLSeedAlias =
  | "name"
  | "fullName"
  | "firstName"
  | "lastName"
  | "email"
  | "username"
  | "password"
  | "phone"
  | "url"
  | "avatar"
  | "image"
  | "slug"
  | "uuid"
  | "ip"
  | "city"
  | "country"
  | "address"
  | "zip"
  | "company"
  | "jobTitle"
  | "title"
  | "description"
  | "sentence"
  | "paragraph"
  | "word"
  | "price"
  | "amount"
  | "token"
  | "date"
  | "pastDate"
  | "futureDate"
  | "boolean"
  | "person.fullName"
  | "person.firstName"
  | "person.lastName"
  | "internet.email"
  | "internet.username"
  | "internet.url"
  | "location.city"
  | "location.country"
  | "commerce.productName"
  | "commerce.price"
  | "lorem.sentence"
  | "lorem.paragraph"
  | (string & {});

export type XQLFieldSeedFn<T = unknown> = (
  faker: any,
  index: number,
) => T | Promise<T>;

export type XQLFieldSeedSource<T = unknown> =
  | XQLSeedAlias
  | readonly T[]
  | XQLFieldSeedFn<T>;

export type XQLFieldMeta<T = unknown> = {
  kind: XQLFieldKind;
  nullable: boolean;
  unique: boolean;
  indexed: boolean;
  hasDefault: boolean;
  defaultValue?: T | (() => T);
  primary?: boolean;
  length?: number;
  minLength?: number;
  maxLength?: number;
  exactLength?: number;
  min?: number;
  max?: number;
  minDate?: Date;
  maxDate?: Date;
  minItems?: number;
  maxItems?: number;
  strongPassword?: boolean;
  precision?: number;
  scale?: number;
  numericMode?: "int" | "float" | "decimal";
  defaultNow?: boolean;
  onUpdate?: boolean;
  enumValues?: readonly string[];
  mimeTypes?: readonly string[];
  seed?: XQLFieldSeedSource<any>;
  hasTransform?: boolean;
};

export function isPlainObject(
  value: unknown,
): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

export type NullableField<F extends XQLField<any>, T> = Omit<
  F,
  "_valueType" | "_outputType"
> & {
  readonly _valueType: T | null;
} & (F extends { readonly _outputType: infer R }
    ? { readonly _outputType: R | null }
    : {});

export type InferFieldOutput<F> = F extends { readonly _outputType: infer R }
  ? R
  : F extends { readonly _valueType: infer U }
    ? U
    : F extends XQLField<infer U>
      ? U
      : never;

export type TransformField<F extends XQLField<any>, R> = Omit<
  F,
  "_outputType"
> & {
  readonly _outputType: R;
};

export type XQLFieldTransform<T, R = unknown> = (
  value: T,
  row: Record<string, any>,
) => R;

const SUBSCRIBERS = new WeakMap<
  XQLField<any>,
  Map<string, (value: unknown, field?: string) => void>
>();

const TRANSFORMERS = new WeakMap<
  XQLField<any>,
  XQLFieldTransform<any, any>[]
>();

class XQLField<T = unknown> {
  declare readonly _valueType: T;
  readonly meta: XQLFieldMeta<T>;

  constructor(kind: XQLFieldKind = "string") {
    this.meta = {
      kind,
      nullable: false,
      unique: false,
      indexed: false,
      hasDefault: false,
    };
    SUBSCRIBERS.set(this, new Map());
    TRANSFORMERS.set(this, []);
  }

  nullable(): NullableField<this, this["_valueType"]> {
    this.meta.nullable = true;
    return this as unknown as NullableField<this, this["_valueType"]>;
  }

  transform<Self extends XQLField<any>, R>(
    this: Self,
    fn: XQLFieldTransform<InferFieldOutput<Self>, R>,
  ): TransformField<Self, R> {
    this.meta.hasTransform = true;
    TRANSFORMERS.get(this)?.push(fn as XQLFieldTransform<any, any>);
    return this as unknown as TransformField<Self, R>;
  }

  default(value: T | (() => T)): this & { readonly _optionalCreate?: true } {
    this.meta.hasDefault = true;
    this.meta.defaultValue = value;
    return this as this & { readonly _optionalCreate?: true };
  }

  unique<Self extends Omit<XQLField<any>, "_valueType">>(this: Self): Self {
    (this as unknown as XQLField<any>).meta.unique = true;
    return this;
  }

  index<Self extends Omit<XQLField<any>, "_valueType">>(this: Self): Self {
    (this as unknown as XQLField<any>).meta.indexed = true;
    return this;
  }

  seed<Self extends Omit<XQLField<any>, "_valueType">>(
    this: Self,
    source: XQLFieldSeedSource<any>,
  ): Self {
    (this as unknown as XQLField<any>).meta.seed = source;
    return this;
  }

  validate(value: T, field?: string) {
    const label = formatFieldLabel(field, "Field");

    if (value === null) {
      if (this.meta.nullable) return;
      throw new XansqlError(`${label} cannot be null.`, {
        code: "NULL_NOT_ALLOWED",
        field,
      });
    }

    if (value === undefined) {
      if (this.meta.nullable || this.meta.hasDefault || this.meta.kind === "id")
        return;
      throw new XansqlError(`${label} is required.`, {
        code: "REQUIRED_FIELD",
        field,
      });
    }

    const subscribers = SUBSCRIBERS.get(this);
    if (!subscribers) return;
    for (const subscriber of subscribers.values()) {
      subscriber(value, field);
    }
  }

  [SUBSCRIBE](name: string, callback: (value: T, field?: string) => void) {
    SUBSCRIBERS.get(this)?.set(
      name,
      callback as (value: unknown, field?: string) => void,
    );
  }

  [TRANSFORM](value: unknown, row: Record<string, unknown>): unknown {
    const transformers = TRANSFORMERS.get(this);
    if (!transformers || transformers.length === 0) {
      return value;
    }
    let current = value;
    for (const fn of transformers) {
      current = fn(current, row);
    }
    return current;
  }
}

export default XQLField;
