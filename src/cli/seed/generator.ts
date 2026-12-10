import type Xansql from "../../Xansql.js";
import type Model from "../../model/Model.js";
import {
  isManyField,
  isOneField,
  quoteIdent,
} from "../../model/build/sqlUtils.js";
import {
  XQLArray,
  XQLEmail,
  XQLField,
  XQLIP,
  XQLName,
  XQLObject,
  XQLPassword,
  XQLPhone,
  XQLPhoto,
  XQLRecord,
  XQLSlug,
  XQLTuple,
  XQLUnion,
  XQLUrl,
  XQLUsername,
  XQLUuid,
  type XQLFieldSeedSource,
} from "../../model/fields/index.js";
import { findPrimaryKeyColumn, resolveRelationModel } from "../../model/registry.js";

export type SeedModelOptions = {
  count: number;
  seed?: number;
  reset?: boolean;
};

export type SeedModelResult = {
  table: string;
  inserted: number;
  parentsSeeded: Record<string, number>;
};

async function loadFaker(seedNumber?: number): Promise<any> {
  const pkg = "@faker-js/faker";
  let mod: any;
  try {
    mod = await import(pkg);
  } catch (err) {
    throw new Error(
      `@faker-js/faker is required for seeding. Install it with: npm install -D @faker-js/faker`,
      { cause: err },
    );
  }
  const faker = mod.faker ?? mod.default?.faker ?? mod.default;
  if (!faker) {
    throw new Error("Could not resolve faker export from @faker-js/faker.");
  }
  if (seedNumber !== undefined) {
    faker.seed(seedNumber);
  }
  return faker;
}

const SEED_ALIAS_MAP: Record<string, (faker: any, field: XQLField<any>) => unknown> = {
  name: (f) => f.person.fullName(),
  fullName: (f) => f.person.fullName(),
  firstName: (f) => f.person.firstName(),
  lastName: (f) => f.person.lastName(),
  email: (f) => f.internet.email().toLowerCase(),
  username: (f) => f.internet.username().toLowerCase(),
  password: (f, field) => generatePassword(f, field),
  phone: (f) => `+1${f.string.numeric(10)}`,
  url: (f) => f.internet.url(),
  avatar: (f) => f.image.avatar(),
  image: (f) => f.image.url(),
  slug: (f) => f.helpers.slugify(f.lorem.words(3)).toLowerCase(),
  uuid: (f) => f.string.uuid(),
  ip: (f) => f.internet.ipv4(),
  city: (f) => f.location.city(),
  country: (f) => f.location.country(),
  address: (f) => f.location.streetAddress(),
  zip: (f) => f.location.zipCode(),
  company: (f) => f.company.name(),
  jobTitle: (f) => f.person.jobTitle(),
  title: (f) => f.lorem.sentence({ min: 2, max: 5 }),
  description: (f) => f.lorem.paragraph(),
  paragraph: (f) => f.lorem.paragraph(),
  sentence: (f) => f.lorem.sentence(),
  word: (f) => f.lorem.word(),
  price: (f) => Number(f.commerce.price({ min: 1, max: 500 })),
  amount: (f) => Number(f.commerce.price({ min: 1, max: 500 })),
  token: (f, field) =>
    f.string.alphanumeric(field.meta.exactLength ?? field.meta.maxLength ?? 32),
  date: (f) => f.date.recent({ days: 30 }),
  pastDate: (f) => f.date.past(),
  futureDate: (f) => f.date.future(),
  boolean: (f) => f.datatype.boolean(),
};

function resolveFakerPath(faker: any, pathStr: string): unknown {
  const parts = pathStr.split(".").filter(Boolean);
  let target: any = faker;
  let parent: any = null;

  for (const part of parts) {
    if (target == null || typeof target !== "object" || !(part in target)) {
      throw new Error(`Unknown faker seed path "${pathStr}".`);
    }
    parent = target;
    target = target[part];
  }

  if (typeof target !== "function") {
    throw new Error(
      `Invalid faker seed path "${pathStr}": target is not a function.`,
    );
  }
  return target.call(parent);
}

function generatePassword(faker: any, field: XQLField<any>): string {
  const min = Math.max(field.meta.minLength ?? 8, 8);
  const max = Math.min(field.meta.maxLength ?? 32, 128);
  const core = `Aa1!${faker.string.alphanumeric(Math.max(4, min - 4))}`;
  return core.slice(0, max);
}

function clampStringLength(
  faker: any,
  value: string,
  field: XQLField<any>,
): string {
  let out = value;
  const exact = field.meta.exactLength;
  const min = exact ?? field.meta.minLength;
  const max = exact ?? field.meta.maxLength ?? field.meta.length;

  if (max !== undefined && out.length > max) {
    out = out.slice(0, max);
  }
  if (min !== undefined && out.length < min) {
    out += faker.string.alphanumeric(min - out.length);
  }
  return out;
}

function coerceToFieldType(
  faker: any,
  field: XQLField<any>,
  value: unknown,
): unknown {
  if (value === null || value === undefined) return value;

  if (field.meta.kind === "number") {
    const num = typeof value === "number" ? value : Number(value);
    if (!Number.isFinite(num)) return value;
    if (field.meta.numericMode === "int") return Math.round(num);
    return num;
  }

  if (field.meta.kind === "string") {
    let str = String(value);
    if (field instanceof XQLName) {
      str = str.replace(/[^a-zA-Z\s'-]/g, "").trim() || "Alice Smith";
    } else if (field instanceof XQLUsername) {
      str = str.replace(/[^a-zA-Z0-9._-]/g, "_");
    } else if (field instanceof XQLSlug) {
      str =
        str
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-+|-+$/g, "") || "item";
    } else if (field instanceof XQLPhone) {
      const digits = str.replace(/[^0-9]/g, "");
      str = digits.length >= 7 && digits.length <= 15
        ? (str.startsWith("+") ? `+${digits}` : digits)
        : `+1${faker.string.numeric(10)}`;
    }
    return clampStringLength(faker, str, field);
  }

  return value;
}

async function resolveExplicitSeed(
  faker: any,
  field: XQLField<any>,
  source: XQLFieldSeedSource<any>,
  index: number,
  col: string,
): Promise<unknown> {
  let raw: unknown;
  if (typeof source === "function") {
    raw = await source(faker, index);
  } else if (Array.isArray(source)) {
    if (source.length === 0) {
      throw new Error(`Seed array for column "${col}" cannot be empty.`);
    }
    raw = faker.helpers.arrayElement(source);
  } else if (typeof source === "string") {
    const aliasFn = SEED_ALIAS_MAP[source];
    raw = aliasFn ? aliasFn(faker, field) : resolveFakerPath(faker, source);
  }
  return coerceToFieldType(faker, field, raw);
}

function generateDefaultStringByColumn(
  faker: any,
  col: string,
  field: XQLField<any>,
): string {
  const lower = col.toLowerCase();
  let raw: string;

  if (field.meta.exactLength !== undefined) {
    raw = faker.string.alphanumeric(field.meta.exactLength);
  } else if (lower.includes("email")) {
    raw = faker.internet.email().toLowerCase();
  } else if (lower.includes("first_name") || lower === "firstname") {
    raw = faker.person.firstName();
  } else if (lower.includes("last_name") || lower === "lastname") {
    raw = faker.person.lastName();
  } else if (lower.includes("name")) {
    raw = faker.person.fullName();
  } else if (lower.includes("city")) {
    raw = faker.location.city();
  } else if (lower.includes("country")) {
    raw = faker.location.country();
  } else if (lower.includes("address")) {
    raw = faker.location.streetAddress();
  } else if (lower.includes("phone")) {
    raw = `+1${faker.string.numeric(10)}`;
  } else if (lower.includes("title")) {
    raw = faker.lorem.sentence({ min: 2, max: 4 });
  } else if (lower.includes("desc") || lower.includes("bio")) {
    raw = faker.lorem.sentence();
  } else if (lower.includes("company")) {
    raw = faker.company.name();
  } else if (lower.includes("url") || lower.includes("link")) {
    raw = faker.internet.url();
  } else {
    raw = faker.lorem.words({ min: 1, max: 3 });
  }

  return clampStringLength(faker, raw, field);
}

async function generateFieldValue(
  faker: any,
  field: XQLField<any>,
  col: string,
  index: number,
): Promise<unknown> {
  if (field.meta.seed !== undefined) {
    return resolveExplicitSeed(faker, field, field.meta.seed, index, col);
  }

  if (field instanceof XQLEmail) {
    return faker.internet.email().toLowerCase();
  }
  if (field instanceof XQLUuid) {
    return faker.string.uuid();
  }
  if (field instanceof XQLUrl) {
    return faker.internet.url();
  }
  if (field instanceof XQLSlug) {
    return faker.helpers.slugify(faker.lorem.words(3)).toLowerCase();
  }
  if (field instanceof XQLName) {
    const clean = faker.person.fullName().replace(/[^a-zA-Z\s'-]/g, "").trim();
    return clampStringLength(faker, clean || "Alice Smith", field);
  }
  if (field instanceof XQLUsername) {
    const clean = faker.internet.username().replace(/[^a-zA-Z0-9._-]/g, "_");
    return clampStringLength(faker, clean, field);
  }
  if (field instanceof XQLPassword) {
    return generatePassword(faker, field);
  }
  if (field instanceof XQLPhone) {
    return `+1${faker.string.numeric(10)}`;
  }
  if (field instanceof XQLIP) {
    return faker.internet.ipv4();
  }
  if (field instanceof XQLPhoto) {
    return `seed-photo-${index + 1}.png`;
  }
  if (field.meta.kind === "file") {
    return `seed-file-${index + 1}.bin`;
  }
  if (field.meta.kind === "binary") {
    return new Uint8Array(Buffer.from(faker.string.alphanumeric(12)));
  }
  if (field.meta.kind === "enum") {
    const values = field.meta.enumValues ?? [];
    if (values.length === 0) {
      throw new Error(`Enum field "${col}" has no allowed values.`);
    }
    return faker.helpers.arrayElement(values);
  }
  if (field.meta.kind === "boolean") {
    return faker.datatype.boolean();
  }
  if (field.meta.kind === "date") {
    const minMs = field.meta.minDate?.getTime();
    const maxMs = field.meta.maxDate?.getTime();
    if (minMs !== undefined || maxMs !== undefined) {
      const from = minMs ?? (maxMs! - 30 * 86400_000);
      const to = maxMs ?? (minMs! + 30 * 86400_000);
      return faker.date.between({ from: new Date(from), to: new Date(to) });
    }
    return faker.date.recent({ days: 30 });
  }
  if (field.meta.kind === "number") {
    const min = field.meta.min ?? 1;
    const max = field.meta.max ?? Math.max(min + 100, 1000);
    if (field.meta.numericMode === "int") {
      return faker.number.int({ min: Math.ceil(min), max: Math.floor(max) });
    }
    const scale = field.meta.scale ?? 2;
    return Number(
      faker.number.float({ min, max, fractionDigits: scale }).toFixed(scale),
    );
  }
  if (field instanceof XQLObject) {
    const obj: Record<string, unknown> = {};
    for (const [key, subField] of Object.entries(field.shape)) {
      obj[key] = await generateFieldValue(
        faker,
        subField as XQLField<any>,
        `${col}.${key}`,
        index,
      );
    }
    return obj;
  }
  if (field instanceof XQLRecord) {
    const rec: Record<string, unknown> = {};
    for (let k = 0; k < 2; k++) {
      const keyVal = field.keySchema
        ? String(
            await generateFieldValue(
              faker,
              field.keySchema,
              `${col}.key`,
              index * 2 + k,
            ),
          )
        : faker.lorem.word();
      rec[keyVal] = await generateFieldValue(
        faker,
        field.valueSchema,
        `${col}.${keyVal}`,
        index * 2 + k,
      );
    }
    return rec;
  }
  if (field instanceof XQLArray) {
    const min = field.meta.minItems ?? 1;
    const max = field.meta.maxItems ?? Math.max(min, 3);
    const len = faker.number.int({ min, max });
    const arr: unknown[] = [];
    for (let k = 0; k < len; k++) {
      arr.push(
        await generateFieldValue(
          faker,
          field.item,
          `${col}[${k}]`,
          index * len + k,
        ),
      );
    }
    return arr;
  }
  if (field instanceof XQLTuple) {
    const out: unknown[] = [];
    for (let k = 0; k < field.items.length; k++) {
      out.push(
        await generateFieldValue(
          faker,
          field.items[k],
          `${col}[${k}]`,
          index,
        ),
      );
    }
    return out;
  }
  if (field instanceof XQLUnion) {
    const picked = faker.helpers.arrayElement(field.types);
    return generateFieldValue(faker, picked, col, index);
  }
  if (field.meta.kind === "json") {
    return { label: faker.lorem.word(), value: faker.number.int({ min: 1, max: 100 }) };
  }

  return generateDefaultStringByColumn(faker, col, field);
}

function makeUniqueCandidate(
  value: unknown,
  field: XQLField<any>,
  attempt: number,
  faker: any,
): unknown {
  if (typeof value === "string") {
    if (field instanceof XQLEmail && value.includes("@")) {
      const [local, domain] = value.split("@");
      return `${local}+${attempt}_${faker.string.alphanumeric(4)}@${domain}`;
    }
    if (field instanceof XQLUuid) {
      return faker.string.uuid();
    }
    const suffix =
      field instanceof XQLUsername
        ? `_${attempt}${faker.string.alphanumeric(3)}`
        : `-${attempt}${faker.string.alphanumeric(3).toLowerCase()}`;
    const max = field.meta.exactLength ?? field.meta.maxLength ?? field.meta.length;
    if (max !== undefined) {
      const keep = Math.max(1, max - suffix.length);
      return clampStringLength(
        faker,
        `${value.slice(0, keep)}${suffix}`,
        field,
      );
    }
    return `${value}${suffix}`;
  }

  if (typeof value === "number") {
    return value + attempt;
  }

  return value;
}

async function loadExistingColumnValues(
  db: Xansql,
  table: string,
  col: string,
): Promise<Set<unknown>> {
  const engine = db.config.dialect.engine;
  const res = await db.query(
    `SELECT ${quoteIdent(col, engine)} FROM ${quoteIdent(table, engine)}`,
  );
  return new Set(res.results.map((r) => r[col]));
}

async function seedModelInternal(
  db: Xansql,
  model: Model,
  count: number,
  faker: any,
  reset: boolean,
  visited: Set<string>,
  parentsSeeded: Record<string, number>,
): Promise<number> {
  if (!Number.isInteger(count) || count <= 0) {
    throw new Error(`Seed count must be a positive integer (received ${count}).`);
  }

  const engine = db.config.dialect.engine;
  if (reset) {
    await db.query(`DELETE FROM ${quoteIdent(model.table, engine)}`);
  }

  visited.add(model.table);

  // Resolve relation parent PKs for XQL.one() fields
  const relationPks = new Map<string, unknown[]>();
  for (const [col, field] of Object.entries(model.schema)) {
    if (!isOneField(field)) continue;

    const parentModel = resolveRelationModel(model, field.schema);
    const parentPk = findPrimaryKeyColumn(parentModel);

    const existingRes = await db.query(
      `SELECT ${quoteIdent(parentPk, engine)} FROM ${quoteIdent(parentModel.table, engine)} LIMIT 1000`,
    );
    let ids = existingRes.results
      .map((r) => r[parentPk])
      .filter((v) => v !== null && v !== undefined);

    if (
      ids.length === 0 &&
      !field.meta.nullable &&
      parentModel.table !== model.table &&
      !visited.has(parentModel.table)
    ) {
      const parentCount = Math.min(Math.max(1, Math.min(count, 5)), 10);
      await seedModelInternal(
        db,
        parentModel,
        parentCount,
        faker,
        false,
        visited,
        parentsSeeded,
      );
      parentsSeeded[parentModel.table] =
        (parentsSeeded[parentModel.table] ?? 0) + parentCount;

      const afterRes = await db.query(
        `SELECT ${quoteIdent(parentPk, engine)} FROM ${quoteIdent(parentModel.table, engine)} LIMIT 1000`,
      );
      ids = afterRes.results
        .map((r) => r[parentPk])
        .filter((v) => v !== null && v !== undefined);
    }

    relationPks.set(col, ids);
  }

  // Track unique columns against both existing rows and the current batch
  const uniqueTracking = new Map<string, Set<unknown>>();
  for (const [col, field] of Object.entries(model.schema)) {
    if (field.meta.unique && field.meta.kind !== "id") {
      uniqueTracking.set(
        col,
        await loadExistingColumnValues(db, model.table, col),
      );
    }
  }

  const rows: Record<string, unknown>[] = [];
  for (let i = 0; i < count; i++) {
    const row: Record<string, unknown> = {};

    for (const [col, field] of Object.entries(model.schema)) {
      if (field.meta.kind === "id" || isManyField(field)) continue;

      if (isOneField(field)) {
        const ids = relationPks.get(col) ?? [];
        if (ids.length > 0) {
          row[col] = faker.helpers.arrayElement(ids);
        } else if (field.meta.nullable) {
          row[col] = null;
        }
        continue;
      }

      // Let createdAt/updatedAt auto-populate unless user added explicit .seed()
      if (field.meta.defaultNow && field.meta.seed === undefined) {
        continue;
      }

      let value = await generateFieldValue(faker, field, col, i);

      const seen = uniqueTracking.get(col);
      if (seen) {
        let attempt = 1;
        while (seen.has(value) && attempt <= 25) {
          value = makeUniqueCandidate(value, field, attempt, faker);
          attempt++;
        }
        seen.add(value);
      }

      row[col] = value;
    }

    rows.push(row);
  }

  // Insert in chunks of 50 to respect dialect bind parameter limits
  const chunkSize = 50;
  let inserted = 0;
  for (let start = 0; start < rows.length; start += chunkSize) {
    const chunk = rows.slice(start, start + chunkSize);
    const created = await model.create({ data: chunk as any });
    inserted += created.length;
  }

  return inserted;
}

export async function seedModelWithFaker(
  db: Xansql,
  model: Model,
  options: SeedModelOptions,
): Promise<SeedModelResult> {
  const faker = await loadFaker(options.seed);
  const visited = new Set<string>();
  const parentsSeeded: Record<string, number> = {};

  const inserted = await seedModelInternal(
    db,
    model,
    options.count,
    faker,
    Boolean(options.reset),
    visited,
    parentsSeeded,
  );

  return {
    table: model.table,
    inserted,
    parentsSeeded,
  };
}
