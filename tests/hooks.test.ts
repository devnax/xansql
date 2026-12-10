import assert from "node:assert/strict";
import { describe, it } from "node:test";
import Xansql, { Model, XQL, XansqlError } from "../src/index";
import SqliteDialect from "../src/dialect/Sqlite/index";
import { generatePushSql } from "../src/cli/sql/snapshot";

describe("Model & Global Lifecycle Hooks", () => {
  it("runs model before/after hooks across CRUD, reads, aggregates, and nested creates without double-firing", async () => {
    const events: string[] = [];

    class AccountSchema extends Model {
      table = "accounts";
      schema = {
        id: XQL.id(),
        name: XQL.name(),
        slug: XQL.slug(),
        secret: XQL.string(),
        active: XQL.boolean().default(true),
        notes: XQL.many(NoteSchema, "account"),
      };

      beforeCreate(args: any, ctx: any) {
        events.push(`model:beforeCreate:${ctx.action}:${ctx.table}`);
        const items = Array.isArray(args.data) ? args.data : [args.data];
        for (const item of items) {
          if (!item.slug && typeof item.name === "string") {
            item.slug = item.name.toLowerCase().replace(/\s+/g, "-");
          }
          if (typeof item.secret === "string" && !item.secret.startsWith("hash:")) {
            item.secret = `hash:${item.secret}`;
          }
        }
      }

      afterCreate(results: any[], _args: any, ctx: any) {
        events.push(`model:afterCreate:${ctx.action}:${results.length}`);
        return results.map(({ secret, ...rest }) => rest);
      }

      beforeFind(args: any, ctx: any) {
        events.push(`model:beforeFind:${ctx.action}`);
        args.where = args.where
          ? { AND: [args.where, { active: true }] }
          : { active: true };
      }

      afterFind(results: any[], _args: any, ctx: any) {
        events.push(`model:afterFind:${ctx.action}:${results.length}`);
        return results.map(({ secret, ...rest }) => rest);
      }

      beforeAggregate(args: any, ctx: any) {
        events.push(`model:beforeAggregate:${ctx.action}`);
        args.where = args.where
          ? { AND: [args.where, { active: true }] }
          : { active: true };
      }

      afterAggregate(results: any[], _args: any, ctx: any) {
        events.push(`model:afterAggregate:${ctx.action}`);
        return results;
      }

      beforeUpdate(args: any, ctx: any) {
        events.push(`model:beforeUpdate:${ctx.action}`);
        if (typeof args.data?.secret === "string") {
          args.data.secret = `hash:${args.data.secret}`;
        }
      }

      afterUpdate(results: any[], _args: any, ctx: any) {
        events.push(`model:afterUpdate:${ctx.action}:${results.length}`);
        return results.map(({ secret, ...rest }) => rest);
      }

      beforeDelete(_args: any, ctx: any) {
        events.push(`model:beforeDelete:${ctx.action}`);
      }

      afterDelete(results: any[], _args: any, ctx: any) {
        events.push(`model:afterDelete:${ctx.action}:${results.length}`);
        return results;
      }
    }

    class NoteSchema extends Model {
      table = "notes";
      schema = {
        id: XQL.id(),
        title: XQL.title(),
        slug: XQL.slug(),
        account: XQL.one(AccountSchema).onDelete("CASCADE"),
      };

      beforeCreate(args: any) {
        const items = Array.isArray(args.data) ? args.data : [args.data];
        for (const item of items) {
          if (!item.slug && typeof item.title === "string") {
            item.slug = item.title.toLowerCase().replace(/\s+/g, "-");
          }
        }
      }
    }

    const db = new Xansql({ dialect: SqliteDialect(":memory:") });
    const AccountModel = db.model(AccountSchema);
    const NoteModel = db.model(NoteSchema);
    for (const sql of generatePushSql(db.models, "sqlite")) {
      await db.query(sql);
    }

    // Create with auto-slug (parent + nested Note) and secret hashing; afterCreate strips secret
    const created = await AccountModel.create({
      data: [
        {
          name: "Alice Admin",
          secret: "rawpass",
          notes: [{ title: "First Note" }],
        } as any,
        {
          name: "Inactive User",
          secret: "hidden",
          active: false,
        } as any,
      ],
    });
    assert.equal(created.length, 2);
    assert.equal(created[0].slug, "alice-admin");
    assert.equal("secret" in created[0], false);
    assert.equal(created[0].notes[0].slug, "first-note");
    assert.deepEqual(events, [
      "model:beforeCreate:create:accounts",
      "model:afterCreate:create:2",
    ]);

    // find, findOne, findById, paginate each fire hooks exactly once and exclude active=false
    events.length = 0;
    const foundAll = await AccountModel.find();
    assert.equal(foundAll.length, 1);
    assert.equal(foundAll[0].name, "Alice Admin");
    assert.equal("secret" in foundAll[0], false);
    assert.deepEqual(events, [
      "model:beforeFind:find",
      "model:afterFind:find:1",
    ]);

    events.length = 0;
    const one = await AccountModel.findOne({ where: { name: "Inactive User" } });
    assert.equal(one, null);
    assert.deepEqual(events, [
      "model:beforeFind:findOne",
      "model:afterFind:findOne:0",
    ]);

    events.length = 0;
    const byId = await AccountModel.findById(created[0].id);
    assert.equal(byId?.name, "Alice Admin");
    assert.equal("secret" in (byId ?? {}), false);
    assert.deepEqual(events, [
      "model:beforeFind:findById",
      "model:afterFind:findById:1",
    ]);

    events.length = 0;
    const page = await AccountModel.paginate({ page: 1, perpage: 10 });
    assert.equal(page.total, 1);
    assert.equal(page.results.length, 1);
    assert.deepEqual(events, [
      "model:beforeFind:paginate",
      "model:beforeAggregate:paginate",
      "model:afterFind:paginate:1",
      "model:afterAggregate:paginate",
    ]);

    // Aggregates respect beforeAggregate soft-filter
    events.length = 0;
    assert.equal(await AccountModel.count(), 1);
    assert.equal(await AccountModel.exists({ name: "Inactive User" }), false);
    assert.deepEqual(events, [
      "model:beforeAggregate:count",
      "model:afterAggregate:count",
      "model:beforeAggregate:exists",
      "model:afterAggregate:exists",
    ]);

    // Update + Delete hooks
    events.length = 0;
    const updated = await AccountModel.update({
      where: { id: created[0].id },
      data: { secret: "newpass" },
    });
    assert.equal("secret" in updated[0], false);
    assert.deepEqual(events, [
      "model:beforeUpdate:update",
      "model:afterUpdate:update:1",
    ]);

    events.length = 0;
    const deleted = await AccountModel.delete({ where: { id: created[0].id } });
    assert.equal(deleted.length, 1);
    assert.equal(await NoteModel.count(), 0);
    assert.deepEqual(events, [
      "model:beforeDelete:delete",
      "model:afterDelete:delete:1",
    ]);

    await db.close();
  });

  it("executes global config.hooks + model hooks in order, rolls back on hook error, and integrates with cache & shards", async () => {
    const order: string[] = [];
    let afterFindRuns = 0;

    class ItemSchema extends Model {
      table = "items";
      schema = {
        id: XQL.id(),
        name: XQL.string(),
        secret: XQL.string().default("top-secret"),
      };

      beforeCreate(args: any, ctx: any) {
        order.push(`model:beforeCreate:${ctx.shard ?? "main"}`);
        if (args.data?.name === "ABORT") {
          throw new XansqlError("Aborted in model.beforeCreate", {
            code: "VALIDATION_ERROR",
          });
        }
      }

      afterCreate(results: any[]) {
        order.push("model:afterCreate");
        if (results[0]?.name === "ROLLBACK_AFTER") {
          throw new Error("afterCreate boom");
        }
        return results;
      }

      beforeFind(_args: any, ctx: any) {
        order.push(`model:beforeFind:${ctx.shard ?? "main"}`);
      }

      afterFind(results: any[]) {
        afterFindRuns++;
        order.push("model:afterFind");
        return results.map(({ secret, ...rest }) => rest);
      }
    }

    const db = new Xansql({
      dialect: SqliteDialect(":memory:"),
      shards: {
        nodes: { eu: SqliteDialect(":memory:") },
      },
      cache: { ttl: 60_000 },
      hooks: {
        beforeCreate(_args, ctx) {
          order.push(`global:beforeCreate:${ctx.model}:${ctx.shard ?? "main"}`);
        },
        afterCreate(_results, _args, ctx) {
          order.push(`global:afterCreate:${ctx.model}`);
        },
        beforeFind(_args, ctx) {
          order.push(`global:beforeFind:${ctx.model}:${ctx.shard ?? "main"}`);
        },
        afterFind(_results, _args, ctx) {
          order.push(`global:afterFind:${ctx.model}`);
        },
      },
    });

    const ItemModel = db.model(ItemSchema);
    for (const sql of generatePushSql(db.models, "sqlite")) {
      await db.query(sql);
      await db.query(sql, [], { shard: "eu" });
    }

    // Order check: global:before -> model:before -> DB -> model:after -> global:after
    await ItemModel.create({ shard: "eu", data: { name: "EU Widget" } });
    assert.deepEqual(order, [
      "global:beforeCreate:ItemSchema:eu",
      "model:beforeCreate:eu",
      "model:afterCreate",
      "global:afterCreate:ItemSchema",
    ]);

    // Throwing in afterCreate rolls back the transaction (row must not exist)
    await assert.rejects(
      () => ItemModel.create({ data: { name: "ROLLBACK_AFTER" } }),
      /afterCreate boom/,
    );
    assert.equal(await ItemModel.count(), 0);

    // Throwing XansqlError in beforeCreate preserves error details
    await assert.rejects(
      () => ItemModel.create({ data: { name: "ABORT" } }),
      (err: any) =>
        err instanceof XansqlError &&
        err.message === "Aborted in model.beforeCreate" &&
        err.model === "ItemSchema",
    );

    // Cache stores transformed afterFind output; cache hit skips DB and afterFind
    order.length = 0;
    const r1 = await ItemModel.find({ shard: "eu", cache: true });
    assert.equal("secret" in r1[0], false);
    assert.equal(afterFindRuns, 1);
    assert.deepEqual(order, [
      "global:beforeFind:ItemSchema:eu",
      "model:beforeFind:eu",
      "model:afterFind",
      "global:afterFind:ItemSchema",
    ]);

    order.length = 0;
    const r2 = await ItemModel.find({ shard: "eu", cache: true });
    assert.equal("secret" in r2[0], false);
    assert.equal(afterFindRuns, 1); // afterFind did not re-run on cache hit
    assert.deepEqual(order, [
      "global:beforeFind:ItemSchema:eu",
      "model:beforeFind:eu",
    ]);

    await db.close();
  });
});
