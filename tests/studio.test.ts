import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import Xansql, { Model, XQL } from "../src/index";
import SqliteDialect from "../src/dialect/Sqlite/index";
import { startStudioServer } from "../src/cli/studio/server";

describe("Xansql Studio Server & API", () => {
  it("enforces token auth and supports meta, pushSchema, CRUD, search, seed, export, SQL, cache purge, and shards", async () => {
    class OrgSchema extends Model {
      table = "orgs";
      schema = {
        id: XQL.id(),
        name: XQL.string().min(2).seed("company").unique(),
        members: XQL.many(MemberSchema, "org"),
      };
    }

    class MemberSchema extends Model {
      table = "members";
      schema = {
        id: XQL.id(),
        name: XQL.string().min(2).seed("name"),
        email: XQL.email(),
        role: XQL.enum(["admin", "member"] as const).default("member"),
        active: XQL.boolean().default(true),
        org: XQL.one(OrgSchema).onDelete("CASCADE"),
        joinedAt: XQL.date().now(),
      };
    }

    const db = new Xansql({
      dialect: SqliteDialect(":memory:"),
      shards: {
        nodes: {
          eu: SqliteDialect(":memory:"),
        },
      },
      cache: {},
    });

    const orgs = db.model(OrgSchema);
    const members = db.model(MemberSchema);
    void orgs;
    void members;

    const studio = await startStudioServer({
      db,
      dbName: "main",
      port: 0,
    });

    const callApi = async (
      endpoint: string,
      opts: { method?: "GET" | "POST"; body?: Record<string, unknown>; auth?: boolean } = {},
    ) => {
      const res = await fetch(`${studio.baseUrl}${endpoint}`, {
        method: opts.method ?? "POST",
        headers: {
          ...(opts.auth !== false ? { "x-studio-token": studio.token } : {}),
          ...(opts.body ? { "Content-Type": "application/json" } : {}),
        },
        body: opts.body ? JSON.stringify(opts.body) : undefined,
      });
      return { status: res.status, headers: res.headers, json: await res.json() as any };
    };

    try {
      // 1. Auth checks
      const unauthHtml = await fetch(`${studio.baseUrl}/`);
      assert.equal(unauthHtml.status, 401);

      const unauthApi = await callApi("/api/meta", { method: "GET", auth: false });
      assert.equal(unauthApi.status, 401);

      const authHtml = await fetch(studio.url);
      assert.equal(authHtml.status, 200);
      assert.match(authHtml.headers.get("set-cookie") ?? "", /xansql_studio_token=/);
      const htmlText = await authHtml.text();
      assert.match(htmlText, /Xansql Studio/);

      // 2. Meta before push shows null rowCount & configured shards
      const metaBefore = await callApi("/api/meta", { method: "GET" });
      assert.equal(metaBefore.status, 200);
      assert.equal(metaBefore.json.dbName, "main");
      assert.equal(metaBefore.json.engine, "sqlite");
      assert.deepEqual(metaBefore.json.shards, ["eu"]);
      assert.equal(metaBefore.json.features.cache, true);
      assert.equal(metaBefore.json.models[0].rowCount, null);

      // 3. Preview push SQL & push schema on default and on shard "eu"
      const previewRes = await callApi("/api/ops", { body: { action: "previewPush" } });
      assert.equal(previewRes.status, 200);
      assert.ok(Array.isArray(previewRes.json.statements));
      assert.ok(previewRes.json.statements.length >= 2);

      const pushRes = await callApi("/api/ops", { body: { action: "pushSchema" } });
      assert.equal(pushRes.status, 200);
      assert.ok(pushRes.json.statements >= 2);

      const pushEu = await callApi("/api/ops", {
        body: { action: "pushSchema", shard: "eu" },
      });
      assert.equal(pushEu.status, 200);

      // 4. Create parent org & member row via Studio mutate endpoint (string coercion + relation)
      const createOrg = await callApi("/api/rows/mutate", {
        body: { action: "create", table: "orgs", data: { name: "Acme" } },
      });
      assert.equal(createOrg.status, 200);
      const orgId = createOrg.json.rows[0].id;

      const createMember = await callApi("/api/rows/mutate", {
        body: {
          action: "create",
          table: "members",
          data: {
            name: "Alice",
            email: "alice@example.com",
            role: "admin",
            active: "true",
            org: String(orgId),
          },
        },
      });
      assert.equal(createMember.status, 200);
      const memberId = createMember.json.rows[0].id;

      // Validation error returns HTTP 400 with field metadata
      const invalidMember = await callApi("/api/rows/mutate", {
        body: {
          action: "create",
          table: "members",
          data: { name: "X", email: "not-an-email", org: orgId },
        },
      });
      assert.equal(invalidMember.status, 400);
      assert.equal(invalidMember.json.field, "name");

      // 5. Relation options (with search filter, limit, and selected value lookup) & paginate search
      const relOpts = await callApi("/api/relation-options", {
        body: { table: "members", column: "org", search: "Acme", limit: 20, value: orgId },
      });
      assert.equal(relOpts.status, 200);
      assert.equal(relOpts.json.options[0].value, orgId);
      assert.equal(relOpts.json.selected.value, orgId);

      const relEmptySearch = await callApi("/api/relation-options", {
        body: { table: "members", column: "org", search: "nonexistent_org_xyz" },
      });
      assert.equal(relEmptySearch.status, 200);
      assert.equal(relEmptySearch.json.options.length, 0);

      const pageRes = await callApi("/api/rows/paginate", {
        body: { table: "members", page: 1, perpage: 25, search: "alice" },
      });
      assert.equal(pageRes.status, 200);
      assert.equal(pageRes.json.total, 1);
      assert.equal(pageRes.json.results[0].email, "alice@example.com");
      assert.equal(typeof pageRes.json.durationMs, "number");

      // 6. Update & delete
      const updRes = await callApi("/api/rows/mutate", {
        body: {
          action: "update",
          table: "members",
          pkValue: memberId,
          data: { name: "Alice Updated" },
        },
      });
      assert.equal(updRes.status, 200);
      assert.equal(updRes.json.rows[0].name, "Alice Updated");

      // 7. Seed with Faker inside Studio (both default and shard "eu")
      const seedRes = await callApi("/api/rows/seed", {
        body: { table: "members", count: 4, seed: 42 },
      });
      assert.equal(seedRes.status, 200);
      assert.equal(seedRes.json.inserted, 4);

      const seedEuRes = await callApi("/api/rows/seed", {
        body: { table: "orgs", count: 2, seed: 10, shard: "eu" },
      });
      assert.equal(seedEuRes.status, 200);
      assert.equal(seedEuRes.json.inserted, 2);

      // Verify shard isolation
      const euMeta = await callApi("/api/meta?shard=eu", { method: "GET" });
      assert.equal(
        euMeta.json.models.find((m: any) => m.table === "orgs").rowCount,
        2,
      );

      // 8. Export CSV & SQL Playground & Purge Cache
      const exportRes = await callApi("/api/rows/export", {
        body: { table: "members", format: "csv" },
      });
      assert.equal(exportRes.status, 200);
      assert.equal(exportRes.json.count, 5);
      assert.match(exportRes.json.data, /^id,name,email,/);

      const sqlRes = await callApi("/api/sql", {
        body: { sql: 'SELECT count(*) AS cnt FROM "members"' },
      });
      assert.equal(sqlRes.status, 200);
      assert.equal(sqlRes.json.results[0].cnt, 5);

      // 8b. Row detail inspector returns parent row + XQL.many children
      const detailRes = await callApi("/api/rows/detail", {
        body: { table: "orgs", pkValue: orgId },
      });
      assert.equal(detailRes.status, 200);
      assert.equal(detailRes.json.row.name, "Acme");
      assert.equal(detailRes.json.children[0].relation, "members");
      assert.equal(detailRes.json.children[0].count, 5);

      // 8c. CSV & JSON bulk import
      const csvImport = await callApi("/api/rows/import", {
        body: {
          table: "members",
          format: "csv",
          data: `name,email,role,org\n"Csv User",csvuser@example.com,member,${orgId}`,
        },
      });
      assert.equal(csvImport.status, 200);
      assert.equal(csvImport.json.inserted, 1);

      const jsonImport = await callApi("/api/rows/import", {
        body: {
          table: "members",
          format: "json",
          data: JSON.stringify([
            { name: "Json User", email: "jsonuser@example.com", role: "admin", org: orgId },
          ]),
        },
      });
      assert.equal(jsonImport.status, 200);
      assert.equal(jsonImport.json.inserted, 1);

      const purgeRes = await callApi("/api/ops", {
        body: { action: "purgeCache" },
      });
      assert.equal(purgeRes.status, 200);

      // Delete created member and bulk delete seeded rows
      const delRes = await callApi("/api/rows/mutate", {
        body: { action: "delete", table: "members", pkValue: memberId },
      });
      assert.equal(delRes.status, 200);
      assert.equal(delRes.json.rows.length, 1);

      const remainingPage = await callApi("/api/rows/paginate", {
        body: { table: "members", page: 1, perpage: 25 },
      });
      const remainingPks = remainingPage.json.results.map((r: any) => r.id);
      const bulkDelRes = await callApi("/api/rows/mutate", {
        body: { action: "delete", table: "members", pkValues: remainingPks },
      });
      assert.equal(bulkDelRes.status, 200);
      assert.equal(bulkDelRes.json.rows.length, remainingPks.length);
    } finally {
      await studio.close();
      await db.close();
    }
  });

  it("uploads, replaces, and deletes XQL.file() columns via multipart mutate", async () => {
    const uploadDir = fs.mkdtempSync(path.join(os.tmpdir(), "xansql-studio-files-"));

    class AssetSchema extends Model {
      table = "assets";
      schema = {
        id: XQL.id(),
        title: XQL.string(),
        avatar: XQL.file(1024 * 1024).mime(["image/png"]).nullable(),
      };
    }

    const db = new Xansql({
      dialect: SqliteDialect(":memory:"),
      file: uploadDir,
    });
    db.model(AssetSchema);

    const studio = await startStudioServer({ db, dbName: "files", port: 0 });

    try {
      await fetch(`${studio.baseUrl}/api/ops`, {
        method: "POST",
        headers: {
          "x-studio-token": studio.token,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ action: "pushSchema" }),
      });

      const metaRes = await fetch(`${studio.baseUrl}/api/meta`, {
        headers: { "x-studio-token": studio.token },
      });
      const metaJson = (await metaRes.json()) as any;
      assert.equal(metaJson.features.file, true);
      const avatarCol = metaJson.models[0].columns.find((c: any) => c.name === "avatar");
      assert.deepEqual(avatarCol.mimeTypes, ["image/png"]);
      assert.equal(avatarCol.maxFileSize, 1024 * 1024);

      const createFd = new FormData();
      createFd.append(
        "payload",
        JSON.stringify({ action: "create", table: "assets", data: { title: "First" } }),
      );
      createFd.append("file:avatar", new File(["png1"], "one.png", { type: "image/png" }));
      const createRes = await fetch(`${studio.baseUrl}/api/rows/mutate`, {
        method: "POST",
        headers: { "x-studio-token": studio.token },
        body: createFd,
      });
      assert.equal(createRes.status, 200);
      const createdJson = (await createRes.json()) as any;
      const firstKey = createdJson.rows[0].avatar;
      assert.match(firstKey, /\.png$/);
      const filesAfterCreate = fs.readdirSync(uploadDir);
      assert.equal(filesAfterCreate.length, 1);
      assert.ok(filesAfterCreate[0].endsWith(firstKey));

      const updFd = new FormData();
      updFd.append(
        "payload",
        JSON.stringify({
          action: "update",
          table: "assets",
          pkValue: createdJson.rows[0].id,
          data: { title: "Updated" },
        }),
      );
      updFd.append("file:avatar", new File(["png2"], "two.png", { type: "image/png" }));
      const updRes = await fetch(`${studio.baseUrl}/api/rows/mutate`, {
        method: "POST",
        headers: { "x-studio-token": studio.token },
        body: updFd,
      });
      assert.equal(updRes.status, 200);
      const updJson = (await updRes.json()) as any;
      const secondKey = updJson.rows[0].avatar;
      assert.match(secondKey, /\.png$/);
      assert.notEqual(secondKey, firstKey);
      const filesAfterUpdate = fs.readdirSync(uploadDir);
      assert.equal(filesAfterUpdate.length, 1);
      assert.ok(filesAfterUpdate[0].endsWith(secondKey));

      await fetch(`${studio.baseUrl}/api/rows/mutate`, {
        method: "POST",
        headers: {
          "x-studio-token": studio.token,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          action: "delete",
          table: "assets",
          pkValue: createdJson.rows[0].id,
        }),
      });
      assert.deepEqual(fs.readdirSync(uploadDir), []);
    } finally {
      await studio.close();
      await db.close();
      fs.rmSync(uploadDir, { recursive: true, force: true });
    }
  });
});
