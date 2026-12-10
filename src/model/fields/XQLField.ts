export const SUBSCRIBE = Symbol("subscribe");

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

export type XQLFieldMeta<T = unknown> = {
  kind: XQLFieldKind;
  nullable: boolean;
  unique: boolean;
  indexed: boolean;
  hasDefault: boolean;
  defaultValue?: T | (() => T);
  primary?: boolean;
  length?: number;
  precision?: number;
  scale?: number;
  numericMode?: "int" | "float" | "decimal";
  defaultNow?: boolean;
  onUpdate?: boolean;
  enumValues?: readonly string[];
  mimeTypes?: readonly string[];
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
  "_valueType"
> & {
  readonly _valueType: T | null;
};

const SUBSCRIBERS = new WeakMap<
  XQLField<any>,
  Map<string, (value: unknown, field?: string) => void>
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
  }

  nullable(): NullableField<this, T> {
    this.meta.nullable = true;
    return this as unknown as NullableField<this, T>;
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

  validate(value: T, field?: string) {
    const label = field ?? "Field";

    if (value === null) {
      if (this.meta.nullable) return;
      throw new Error(`${label} cannot be null`);
    }

    if (value === undefined) {
      if (this.meta.nullable || this.meta.hasDefault || this.meta.kind === "id")
        return;
      throw new Error(`${label} is required`);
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
}

export default XQLField;
