import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import Xansql, { Model, XQL } from "../src/index";
import SqliteDialect from "../src/dialect/Sqlite/index";
import { generatePushSql } from "../src/cli/sql/snapshot";

describe("Schema-level XQLField.transform()", () => {
  it("transforms scalar fields, supports undefined omission, chaining, row context, nullable, and transform: false opt-out", async () => {
    class MemberSchema extends Model {
      table = "members";
      schema = {
        id: XQL.id().transform((id) => `mem_${id}`),
        name: XQL.string().transform((v) => v.trim().toUpperCase()),
        email: XQL.string(),
        password: XQL.string().transform(() => undefined),
        bio: XQL.string()
          .nullable()
          .transform((v) => (v ? v.trim() : "N/A")),
        tagLen: XQL.string()
          .transform((v) => v.trim())
          .transform((v) => v.length),
        label: XQL.string().transform((v, row) => `${v} (${String(row.email)})`),
        joinedAt: XQL.date().transform((d) => d.toISOString().slice(0, 10)),
      };
    }

    const db = new Xansql({
      dialect: SqliteDialect(":memory:"),
    });
    const members = db.model(MemberSchema);
    for (const sql of generatePushSql(db.models, db.config.dialect.engine)) {
      await db.query(sql);
    }

    // create returns transformed row
    const created = await members.create({
      data: {
        name: "  alice  ",
        email: "alice@example.com",
        password: "super-secret-password",
        bio: null,
        tagLen: "  alpha  ",
        label: "Admin",
        joinedAt: new Date("2025-05-01T12:30:00.000Z"),
      },
    });

    assert.equal(created.length, 1);
    assert.equal(created[0].id, "mem_1");
    assert.equal(created[0].name, "ALICE");
    assert.equal("password" in created[0], false);
    assert.equal(created[0].bio, "N/A");
    assert.equal(created[0].tagLen, 5);
    assert.equal(created[0].label, "Admin (alice@example.com)");
    assert.equal(created[0].joinedAt, "2025-05-01");

    // find / findOne / findById / paginate transform consistently
    const foundOne = await members.findOne({ where: { email: "alice@example.com" } });
    assert.ok(foundOne);
    assert.equal(foundOne.id, "mem_1");
    assert.equal("password" in foundOne, false);
    assert.equal(foundOne.joinedAt, "2025-05-01");

    const byId = await members.findById(1);
    assert.ok(byId);
    assert.equal(byId.id, "mem_1");

    const paged = await members.paginate({ page: 1, perpage: 10 });
    assert.equal(paged.results.length, 1);
    assert.equal(paged.results[0].name, "ALICE");

    // transform: false returns raw parsed values
    const raw = await members.findOne({
      where: { email: "alice@example.com" },
      transform: false,
    });
    assert.ok(raw);
    assert.equal(raw.id, 1);
    assert.equal(raw.name, "  alice  ");
    assert.equal(raw.password, "super-secret-password");
    assert.equal(raw.bio, null);
    assert.equal(raw.tagLen, "  alpha  ");
    assert.equal(raw.label, "Admin");
    assert.ok(raw.joinedAt instanceof Date);

    // update still resolves raw PKs internally even when id field has a transformer
    const updated = await members.update({
      where: { email: "alice@example.com" },
      data: { name: "  alice updated  " },
    });
    assert.equal(updated.length, 1);
    assert.equal(updated[0].id, "mem_1");
    assert.equal(updated[0].name, "ALICE UPDATED");

    // delete still resolves raw PKs internally and returns transformed deleted rows
    const deleted = await members.delete({
      where: { email: "alice@example.com" },
    });
    assert.equal(deleted.length, 1);
    assert.equal(deleted[0].id, "mem_1");
    assert.equal(deleted[0].name, "ALICE UPDATED");
  });

  it("transforms nested relations and self-relations without breaking PK/FK hydration", async () => {
    class AuthorSchema extends Model {
      table = "t_authors";
      schema = {
        id: XQL.id().transform((id) => `a_${id}`),
        name: XQL.string().transform((v) => v.toUpperCase()),
        secretKey: XQL.string().transform(() => undefined),
        mentor: XQL.one(AuthorSchema).nullable(),
        articles: XQL.many(ArticleSchema, "author"),
      };
    }

    class ArticleSchema extends Model {
      table = "t_articles";
      schema = {
        id: XQL.id().transform((id) => `art_${id}`),
        title: XQL.string().transform((v) => `[${v}]`),
        publishedAt: XQL.date().transform((d) => d.getUTCFullYear()),
        author: XQL.one(AuthorSchema),
        comments: XQL.many(CommentSchema, "article"),
      };
    }

    class CommentSchema extends Model {
      table = "t_comments";
      schema = {
        id: XQL.id().transform((id) => `c_${id}`),
        body: XQL.string().transform((v) => v.trim()),
        article: XQL.one(ArticleSchema),
        writer: XQL.one(AuthorSchema),
      };
    }

    const db = new Xansql({
      dialect: SqliteDialect(":memory:"),
    });
    const authors = db.model(AuthorSchema);
    const articles = db.model(ArticleSchema);
    const comments = db.model(CommentSchema);
    for (const sql of generatePushSql(db.models, db.config.dialect.engine)) {
      await db.query(sql);
    }

    const [mentor] = await authors.create({
      data: { name: "Grace", secretKey: "m-sec", mentor: null },
      transform: false,
    });
    const [author] = await authors.create({
      data: { name: "Ada", secretKey: "a-sec", mentor: mentor.id },
      transform: false,
    });
    const [article] = await articles.create({
      data: {
        title: "Compilers",
        publishedAt: new Date("2024-07-10T00:00:00.000Z"),
        author: author.id,
      },
      transform: false,
    });
    await comments.create({
      data: {
        body: "  Great post!  ",
        article: article.id,
        writer: mentor.id,
      },
    });

    // Deep relation query with explicit and omitted FKs/PKs
    const results = await authors.find({
      where: { name: "Ada" },
      select: {
        id: true,
        name: true,
        secretKey: true,
        mentor: {
          name: true,
        },
        articles: {
          title: true,
          publishedAt: true,
          comments: {
            id: true,
            body: true,
            article: { id: true, title: true },
            writer: {
              id: true,
              name: true,
              secretKey: true,
            },
          },
        },
      },
    });

    assert.equal(results.length, 1);
    const row = results[0];
    assert.equal(row.id, "a_2");
    assert.equal(row.name, "ADA");
    assert.equal("secretKey" in row, false);
    assert.deepEqual(row.mentor, { name: "GRACE" });
    assert.equal(row.articles.length, 1);
    assert.equal(row.articles[0].title, "[Compilers]");
    assert.equal(row.articles[0].publishedAt, 2024);
    assert.equal(row.articles[0].comments.length, 1);
    assert.deepEqual(row.articles[0].comments[0], {
      id: "c_1",
      body: "Great post!",
      article: {
        id: "art_1",
        title: "[Compilers]",
      },
      writer: {
        id: "a_1",
        name: "GRACE",
      },
    });

    // Propagates transform: false down into all nested relations
    const rawResults = await authors.find({
      where: { name: "Ada" },
      transform: false,
      select: {
        id: true,
        name: true,
        secretKey: true,
        mentor: { name: true },
        articles: {
          title: true,
          publishedAt: true,
          comments: {
            body: true,
            writer: { id: true, name: true },
          },
        },
      },
    });

    assert.equal(rawResults[0].id, 2);
    assert.equal(rawResults[0].name, "Ada");
    assert.equal(rawResults[0].secretKey, "a-sec");
    assert.deepEqual(rawResults[0].mentor, { name: "Grace" });
    assert.equal(rawResults[0].articles[0].title, "Compilers");
    assert.ok(rawResults[0].articles[0].publishedAt instanceof Date);
    assert.equal(rawResults[0].articles[0].comments[0].body, "  Great post!  ");
    assert.deepEqual(rawResults[0].articles[0].comments[0].writer, {
      id: 1,
      name: "Grace",
    });
  });

  it("transforms nested composite fields (object, array, record, tuple) recursively", async () => {
    class ProfileSchema extends Model {
      table = "t_profiles";
      schema = {
        id: XQL.id(),
        meta: XQL.object({
          handle: XQL.string().transform((s) => `@${s}`),
          avatar: XQL.string().transform((id) => `https://cdn.test/${id}`),
        }),
        tags: XQL.array(XQL.string().transform((t) => t.toLowerCase())),
        scores: XQL.record(
          XQL.string().transform((k) => k.toUpperCase()),
          XQL.number().transform((n) => n * 10),
        ),
        coords: XQL.tuple([
          XQL.number().transform((n) => Number(n.toFixed(1))),
          XQL.string().transform((s) => s.trim()),
        ]),
      };
    }

    const db = new Xansql({
      dialect: SqliteDialect(":memory:"),
    });
    const profiles = db.model(ProfileSchema);
    for (const sql of generatePushSql(db.models, db.config.dialect.engine)) {
      await db.query(sql);
    }
    const [created] = await profiles.create({
      data: {
        meta: { handle: "devnax", avatar: "pic_9.png" },
        tags: ["TypeScript", "SQL"],
        scores: { math: 9, physics: 8 },
        coords: [23.789, "  Dhaka  "],
      },
    });

    assert.deepEqual(created.meta, {
      handle: "@devnax",
      avatar: "https://cdn.test/pic_9.png",
    });
    assert.deepEqual(created.tags, ["typescript", "sql"]);
    assert.deepEqual(created.scores, { MATH: 90, PHYSICS: 80 });
    assert.deepEqual(created.coords, [23.8, "Dhaka"]);
  });

  it("keeps file storage cleanup working when file columns use transform(), and respects afterFind/cache ordering", async () => {
    const uploadDir = fs.mkdtempSync(
      path.join(os.tmpdir(), "xansql-transform-files-"),
    );
    try {
      const hookObserved: string[] = [];

      class GallerySchema extends Model {
        table = "t_gallery";
        schema = {
          id: XQL.id(),
          title: XQL.string(),
          avatar: XQL.photo().transform(
            (key) => `https://cdn.example.com/${key}`,
          ),
        };

        afterFind(results: any[]) {
          for (const r of results) {
            hookObserved.push(String(r.avatar));
          }
          return results;
        }
      }

      const db = new Xansql({
        dialect: SqliteDialect(":memory:"),
        file: uploadDir,
        cache: { ttl: 60_000 },
      });
      const gallery = db.model(GallerySchema);
      for (const sql of generatePushSql(db.models, db.config.dialect.engine)) {
        await db.query(sql);
      }

      const [created] = await gallery.create({
        data: {
          title: "One",
          avatar: new File(["1234"], "first.png", { type: "image/png" }),
        },
      });

      assert.equal(typeof created.avatar, "string");
      assert.ok(String(created.avatar).startsWith("https://cdn.example.com/"));
      const firstKey = String(created.avatar).replace(
        "https://cdn.example.com/",
        "",
      );
      assert.equal(fs.readdirSync(uploadDir).length, 1);

      // find runs transform before afterFind and populates cache separately from transform: false
      const found = await gallery.find();
      assert.equal(found[0].avatar, `https://cdn.example.com/${firstKey}`);
      assert.deepEqual(hookObserved, [`https://cdn.example.com/${firstKey}`]);

      const foundRaw = await gallery.find({ transform: false });
      assert.equal(foundRaw[0].avatar, firstKey);

      // Replacing file cleans up raw storage key (not CDN URL!)
      const [updated] = await gallery.update({
        where: { id: 1 },
        data: {
          avatar: new File(["5678"], "second.png", { type: "image/png" }),
        },
      });
      const secondKey = String(updated.avatar).replace(
        "https://cdn.example.com/",
        "",
      );
      assert.notEqual(secondKey, firstKey);
      assert.equal(fs.readdirSync(uploadDir).length, 1);

      // Deleting row cleans up second raw storage key
      await gallery.delete({ where: { id: 1 } });
      assert.equal(fs.readdirSync(uploadDir).length, 0);
    } finally {
      fs.rmSync(uploadDir, { recursive: true, force: true });
    }
  });
});
