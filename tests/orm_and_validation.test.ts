import assert from "node:assert/strict";
import { describe, it } from "node:test";
import Xansql, { Model, XQL } from "../src/index";
import SqliteDialect from "../src/dialect/Sqlite/index";
import { generatePushSql } from "../src/cli/sql/snapshot";

class OrgSchema extends Model {
  table = "orgs";
  schema = {
    id: XQL.id(),
    name: XQL.string().min(2).max(50),
    slug: XQL.slug().unique(),
    members: XQL.many(MemberSchema, "org"),
  };
}

class MemberSchema extends Model {
  table = "members";
  schema = {
    id: XQL.id(),
    username: XQL.username(),
    email: XQL.email().unique(),
    role: XQL.enum(["owner", "dev", "guest"] as const).default("dev"),
    age: XQL.number().int().min(13).max(120).nullable(),
    tags: XQL.array(XQL.string()).default([]),
    profile: XQL.object({
      bio: XQL.string().max(100),
      score: XQL.number().positive(),
    }).nullable(),
    org: XQL.one(OrgSchema).nullable().onDelete("SET NULL"),
    tasks: XQL.many(TaskSchema, "assignee"),
  };
}

class TaskSchema extends Model {
  table = "tasks";
  schema = {
    id: XQL.id(),
    title: XQL.title(),
    done: XQL.boolean().default(false),
    assignee: XQL.one(MemberSchema).onDelete("CASCADE"),
  };
}

async function setupOrmDb() {
  const db = new Xansql({ dialect: SqliteDialect(":memory:") });
  const OrgModel = db.model(OrgSchema);
  const MemberModel = db.model(MemberSchema);
  const TaskModel = db.model(TaskSchema);
  for (const sql of generatePushSql(db.models, "sqlite")) {
    await db.query(sql);
  }
  return { db, OrgModel, MemberModel, TaskModel };
}

describe("ORM Queries, Relations & Field Validation", () => {
  it("validates composite and preset XQL field schemas", () => {
    XQL.uuid().validate("550e8400-e29b-41d4-a716-446655440000", "id");
    assert.throws(() => XQL.uuid().validate("bad-uuid", "id"));

    XQL.slug().validate("my-cool-slug", "slug");
    assert.throws(() => XQL.slug().validate("Bad Slug!", "slug"));

    XQL.password(true).validate("Strong@123", "pw");
    assert.throws(() => XQL.password(true).validate("weakpass", "pw"));

    XQL.url().validate("https://xansql.dev/docs", "url");
    assert.throws(() => XQL.url().validate("not-a-url", "url"));

    XQL.phone().validate("+15551234567", "phone");
    assert.throws(() => XQL.phone().validate("abc", "phone"));

    XQL.ip().validate("192.168.1.1", "ip");
    assert.throws(() => XQL.ip().validate("999.999.999.999", "ip"));

    const tuple = XQL.tuple([XQL.string(), XQL.number().int()]);
    tuple.validate(["ok", 5], "tuple");
    assert.throws(() => tuple.validate(["ok", 5.5] as any, "tuple"));
    assert.throws(() => tuple.validate(["ok"] as any, "tuple"));

    const rec = XQL.record(XQL.string(), XQL.number().min(0));
    rec.validate({ a: 1, b: 0 }, "rec");
    assert.throws(() => rec.validate({ a: -1 }, "rec"));

    const union = XQL.union([XQL.string(), XQL.boolean()]);
    union.validate("yes", "u");
    union.validate(true, "u");
    assert.throws(() => union.validate(42 as any, "u"));

    const d = XQL.date().min(new Date("2025-01-01")).max(new Date("2027-01-01"));
    d.validate(new Date("2026-06-01"), "d");
    assert.throws(() => d.validate(new Date("2020-01-01"), "d"));

    const bin = XQL.binary().maxSize(4);
    bin.validate(new Uint8Array([1, 2, 3]), "bin");
    assert.throws(() => bin.validate(new Uint8Array([1, 2, 3, 4, 5]), "bin"));
  });

  it("supports relation EXISTS filtering, logical combinators, ordering, and pagination", async () => {
    const { db, OrgModel, MemberModel, TaskModel } = await setupOrmDb();

    const [acme, beta] = await OrgModel.create({
      data: [
        { name: "Acme Corp", slug: "acme-corp" },
        { name: "Beta Labs", slug: "beta-labs" },
      ],
    });

    await MemberModel.create({
      data: [
        {
          username: "alice_dev",
          email: "alice@acme.dev",
          role: "owner",
          age: 30,
          tags: ["ts", "sql"],
          profile: { bio: "Lead", score: 99 },
          org: acme.id,
          tasks: [
            { title: "Build ORM", done: true },
            { title: "Write Docs", done: false },
          ],
        },
        {
          username: "bob_guest",
          email: "bob@beta.dev",
          role: "guest",
          age: 20,
          org: beta.id,
          tasks: [{ title: "Review PR", done: false }],
        },
        {
          username: "carol_dev",
          email: "carol@acme.dev",
          role: "dev",
          age: 25,
          org: acme.id,
        },
      ],
    });

    // Many EXISTS + nested one EXISTS
    const orgsWithDoneTasks = await OrgModel.find({
      where: {
        members: { tasks: { done: true } },
      },
      select: { id: true, slug: true },
    });
    assert.deepEqual(
      orgsWithDoneTasks.map((o) => o.slug),
      ["acme-corp"],
    );

    const tasksForOwner = await TaskModel.find({
      where: {
        assignee: { role: "owner", org: { slug: "acme-corp" } },
      },
      order: { assignee: { username: "asc" }, id: "desc" },
      select: { id: true, title: true, assignee: { username: true } },
    });
    assert.deepEqual(
      tasksForOwner.map((t) => t.title),
      ["Write Docs", "Build ORM"],
    );

    // OR / AND / NOT + findOne + findById
    const matched = await MemberModel.find({
      where: {
        OR: [{ role: "owner" }, { age: { lt: 22 } }],
        NOT: { username: "nobody" },
      },
      order: { id: "asc" },
    });
    assert.deepEqual(
      matched.map((m) => m.username),
      ["alice_dev", "bob_guest"],
    );

    const one = await MemberModel.findOne({ where: { username: "carol_dev" } });
    assert.equal(one?.email, "carol@acme.dev");
    const byId = await MemberModel.findById(one!.id, {
      select: { id: true, username: true, org: { slug: true } },
    });
    assert.equal((byId as any)?.org?.slug, "acme-corp");

    // Paginate
    const page1 = await MemberModel.paginate({
      page: 1,
      perpage: 2,
      order: { id: "asc" },
    });
    assert.equal(page1.total, 3);
    assert.equal(page1.pages, 2);
    assert.equal(page1.results.length, 2);

    // SET NULL when Org deleted; CASCADE when Member deleted
    await OrgModel.delete({ where: { id: acme.id } });
    const aliceAfterOrgDel = await MemberModel.findOne({
      where: { username: "alice_dev" },
    });
    assert.equal(aliceAfterOrgDel?.org, null);

    await MemberModel.delete({ where: { id: aliceAfterOrgDel!.id } });
    assert.equal(
      await TaskModel.count({ assignee: aliceAfterOrgDel!.id }),
      0,
    );

    await db.close();
  });
});
