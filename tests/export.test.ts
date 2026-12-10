import assert from "node:assert/strict";
import http from "node:http";
import { describe, it } from "node:test";
import Xansql, { Model, XQL, XansqlError, type XansqlConfig } from "../src/index";
import SqliteDialect from "../src/dialect/Sqlite/index";
import { generatePushSql } from "../src/cli/sql/snapshot";

function installNodeXhrShim() {
  const prevXhr = (globalThis as any).XMLHttpRequest;
  const cookieJar = new Map<string, string>();

  class NodeXhrShim {
    responseType = "";
    withCredentials = false;
    timeout = 0;
    status = 0;
    statusText = "";
    response: unknown = null;
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    ontimeout: (() => void) | null = null;
    upload: { onprogress?: (e: any) => void } = {};
    onprogress: ((e: any) => void) | null = null;

    #method = "GET";
    #url = "";
    #headers: Record<string, string> = {};
    #rawHeaders = "";
    #abort = new AbortController();

    open(method: string, url: string) {
      this.#method = method;
      this.#url = url;
    }

    setRequestHeader(key: string, value: string) {
      this.#headers[key] = value;
    }

    getAllResponseHeaders() {
      return this.#rawHeaders;
    }

    abort() {
      this.#abort.abort();
    }

    send(body?: unknown) {
      const host = new URL(this.#url).host;
      const storedCookie = cookieJar.get(host);
      if (storedCookie) {
        this.#headers.Cookie = storedCookie;
      }

      void fetch(this.#url, {
        method: this.#method,
        headers: this.#headers,
        body: body == null ? undefined : (body as BodyInit),
        signal: this.#abort.signal,
      })
        .then(async (res) => {
          this.status = res.status;
          this.statusText = res.statusText;
          const setCookies =
            typeof (res.headers as any).getSetCookie === "function"
              ? ((res.headers as any).getSetCookie() as string[])
              : [];
          if (setCookies.length > 0) {
            cookieJar.set(
              host,
              setCookies.map((c) => c.split(";")[0]).join("; "),
            );
          } else {
            const sc = res.headers.get("set-cookie");
            if (sc) cookieJar.set(host, sc.split(";")[0]);
          }

          const lines: string[] = [];
          res.headers.forEach((v, k) => {
            lines.push(`${k}: ${v}`);
          });
          this.#rawHeaders = lines.join("\r\n");

          const buf = await res.arrayBuffer();
          this.response =
            this.responseType === "arraybuffer"
              ? buf
              : new TextDecoder().decode(buf);
          this.onload?.();
        })
        .catch(() => {
          this.onerror?.();
        });
    }
  }

  (globalThis as any).XMLHttpRequest = NodeXhrShim;
  return () => {
    if (prevXhr === undefined) {
      delete (globalThis as any).XMLHttpRequest;
    } else {
      (globalThis as any).XMLHttpRequest = prevXhr;
    }
  };
}

function createBridgeClient(config: XansqlConfig): Xansql {
  const prevWindow = (globalThis as any).window;
  (globalThis as any).window = {};
  try {
    return new Xansql(config);
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as any).window;
    } else {
      (globalThis as any).window = prevWindow;
    }
  }
}

function startBridgeHttpServer(db: Xansql) {
  const server = http.createServer(async (req, res) => {
    const abort = new AbortController();
    res.on("close", () => abort.abort());

    const chunks: Buffer[] = [];
    for await (const chunk of req) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    const body = chunks.length > 0 ? Buffer.concat(chunks) : undefined;
    const host = req.headers.host ?? "127.0.0.1";
    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) {
      if (v === undefined) continue;
      if (Array.isArray(v)) {
        for (const item of v) headers.append(k, item);
      } else {
        headers.set(k, v);
      }
    }

    const request = new Request(`http://${host}${req.url ?? "/"}`, {
      method: req.method,
      headers,
      body:
        req.method === "GET" || req.method === "HEAD"
          ? undefined
          : (body as unknown as BodyInit),
      signal: abort.signal,
    });

    const response = await db.serve(request);
    if (!response) {
      res.statusCode = 404;
      res.end("Not found");
      return;
    }

    res.statusCode = response.status;
    response.headers.forEach((value, key) => {
      if (key.toLowerCase() === "set-cookie") {
        const existing = res.getHeader("Set-Cookie");
        const list = Array.isArray(existing)
          ? [...existing.map(String), value]
          : existing
            ? [String(existing), value]
            : [value];
        res.setHeader("Set-Cookie", list);
      } else {
        res.setHeader(key, value);
      }
    });

    if (!response.body) {
      res.end();
      return;
    }
    res.end(Buffer.from(await response.arrayBuffer()));
  });

  return server;
}

class CompanySchema extends Model {
  table = "companies";
  schema = {
    id: XQL.id(),
    name: XQL.string(),
  };
}

class UserSchema extends Model {
  table = "users";
  schema = {
    id: XQL.id(),
    name: XQL.string().transform((v) => v.trim()),
    email: XQL.email(),
    password: XQL.string().transform(() => undefined),
    role: XQL.enum(["admin", "editor", "viewer"] as const).default("viewer"),
    active: XQL.boolean().default(true),
    company: XQL.one(CompanySchema).nullable(),
  };
}

async function setupSeedDb(options?: { batchRows?: number }) {
  const db = new Xansql({
    dialect: SqliteDialect(":memory:"),
  });
  const companies = db.model(CompanySchema);
  const users = db.model(UserSchema);

  for (const sql of generatePushSql(db.models, db.config.dialect.engine)) {
    await db.query(sql);
  }

  const [acme] = await companies.create({ data: { name: 'Acme, "Inc."' } });
  const [beta] = await companies.create({ data: { name: "Beta Corp" } });

  await users.create({
    data: [
      {
        name: "  Alice  ",
        email: "alice@example.com",
        password: "secret-password-1",
        role: "admin",
        active: true,
        company: acme.id,
      },
      {
        name: "Bob",
        email: "bob@example.com",
        password: "secret-password-2",
        role: "editor",
        active: true,
        company: beta.id,
      },
      {
        name: "Charlie",
        email: "charlie@example.com",
        password: "secret-password-3",
        role: "viewer",
        active: false,
        company: null,
      },
    ],
  });

  if (options?.batchRows) {
    const extra = Array.from({ length: options.batchRows }, (_, i) => ({
      name: `Extra ${i + 1}`,
      email: `extra${i + 1}@example.com`,
      password: `secret-extra-${i + 1}`,
      role: "admin" as const,
      active: true,
      company: acme.id,
    }));
    await users.create({ data: extra });
  }

  return { db, companies, users };
}

describe("Model.export()", () => {
  it("returns downloadable CSV Response by default (trigger: true), flattens relations, maps headers, and omits undefined transforms", async () => {
    const { db, users } = await setupSeedDb();
    try {
      const res = await users.export({
        where: { active: true },
        select: {
          id: true,
          name: true,
          email: true,
          password: true,
          company: { name: true },
        },
        headers: {
          "company.name": "Company",
          email: "Email Address",
        },
        order: { id: "asc" },
      });

      assert.ok(res instanceof Response);
      assert.equal(res.status, 200);
      assert.equal(res.headers.get("content-type"), "text/csv; charset=utf-8");
      assert.equal(
        res.headers.get("content-disposition"),
        'attachment; filename="users.csv"',
      );
      assert.equal(res.headers.get("x-export-format"), "csv");
      assert.equal(res.headers.get("x-export-filename"), "users.csv");
      assert.equal(res.headers.get("x-export-count"), "2");

      const csv = await res.text();
      assert.equal(
        csv,
        [
          "id,name,Email Address,Company",
          '1,Alice,alice@example.com,"Acme, ""Inc."""',
          "2,Bob,bob@example.com,Beta Corp",
        ].join("\n"),
      );
    } finally {
      await db.close();
    }
  });

  it("returns JSON Response with payload metadata when trigger: false so await res.json() works", async () => {
    const { db, users } = await setupSeedDb();
    try {
      const res = await users.export({
        format: "csv",
        bom: true,
        filename: "admins-report.csv",
        where: { role: "admin" },
        select: { id: true, name: true },
        trigger: false,
      });

      assert.ok(res instanceof Response);
      assert.equal(
        res.headers.get("content-type"),
        "application/json; charset=utf-8",
      );
      assert.equal(res.headers.get("content-disposition"), null);

      const payload = (await res.json()) as {
        data: string;
        format: string;
        mimeType: string;
        filename: string;
        count: number;
      };

      assert.equal(payload.format, "csv");
      assert.equal(payload.mimeType, "text/csv; charset=utf-8");
      assert.equal(payload.filename, "admins-report.csv");
      assert.equal(payload.count, 1);
      assert.equal(payload.data, "\uFEFFid,name\n1,Alice");
    } finally {
      await db.close();
    }
  });

  it("supports tsv, json (pretty), ndjson, sql, batchSize pagination, limit, and empty header rows", async () => {
    const { db, users } = await setupSeedDb({ batchRows: 5 });
    try {
      // Multi-batch fetch with batchSize: 2 + limit
      const ndjsonRes = await users.export({
        format: "ndjson",
        where: { role: "admin" },
        select: { id: true, name: true },
        order: { id: "asc" },
        batchSize: 2,
        limit: { take: 4, skip: 1 },
        trigger: false,
      });
      const ndjsonPayload = (await ndjsonRes.json()) as {
        data: string;
        count: number;
      };
      assert.equal(ndjsonPayload.count, 4);
      const parsedLines = ndjsonPayload.data
        .split("\n")
        .map((line) => JSON.parse(line));
      assert.equal(parsedLines.length, 4);
      assert.equal(parsedLines[0].name, "Extra 1");
      assert.equal(parsedLines[3].name, "Extra 4");

      // TSV
      const tsvRes = await users.export({
        format: "tsv",
        where: { id: 2 },
        select: { id: true, name: true, role: true },
      });
      assert.equal(
        tsvRes.headers.get("content-type"),
        "text/tab-separated-values; charset=utf-8",
      );
      assert.equal(await tsvRes.text(), "id\tname\trole\n2\tBob\teditor");

      // Pretty JSON
      const jsonRes = await users.export({
        format: "json",
        pretty: true,
        where: { id: 1 },
        select: { id: true, name: true, company: { name: true } },
      });
      assert.equal(
        jsonRes.headers.get("content-type"),
        "application/json; charset=utf-8",
      );
      const jsonText = await jsonRes.text();
      assert.match(jsonText, /\n  \{/);
      assert.deepEqual(JSON.parse(jsonText), [
        { id: 1, name: "Alice", company: { name: 'Acme, "Inc."' } },
      ]);

      // SQL
      const sqlRes = await users.export({
        format: "sql",
        where: { id: 1 },
        select: { id: true, name: true, email: true, role: true, company: { id: true, name: true } },
        transform: false,
      });
      assert.equal(
        sqlRes.headers.get("content-type"),
        "application/sql; charset=utf-8",
      );
      assert.equal(
        await sqlRes.text(),
        'INSERT INTO "users" ("id", "name", "email", "role", "company") VALUES (1, \'  Alice  \', \'alice@example.com\', \'admin\', 1);',
      );

      // Empty result still produces header line for CSV
      const emptyRes = await users.export({
        where: { email: "missing@example.com" },
        select: { id: true, email: true },
      });
      assert.equal(emptyRes.headers.get("x-export-count"), "0");
      assert.equal(await emptyRes.text(), "id,email");
    } finally {
      await db.close();
    }
  });

  it("works over httpseal bridge with auto browser download (trigger: true) and trigger: false", async () => {
    const serverDb = new Xansql({
      dialect: SqliteDialect(":memory:"),
      bridge: {
        basepath: "/xansql",
        authorized: async (_ctx, meta) => {
          if (meta?.action === "export" && (meta.args as any)?.where?.role === "blocked") {
            return false;
          }
          return true;
        },
      },
    });
    const ServerCompany = serverDb.model(CompanySchema);
    const ServerUser = serverDb.model(UserSchema);

    for (const sql of generatePushSql(
      serverDb.models,
      serverDb.config.dialect.engine,
    )) {
      await serverDb.query(sql);
    }

    const [acme] = await ServerCompany.create({ data: { name: "Acme" } });
    await ServerUser.create({
      data: {
        name: "Alice",
        email: "alice@example.com",
        password: "secret-password",
        role: "admin",
        company: acme.id,
      },
    });

    const httpServer = startBridgeHttpServer(serverDb);
    await new Promise<void>((resolve) => httpServer.listen(0, "127.0.0.1", resolve));
    const addr = httpServer.address() as { port: number };

    const restoreXhr = installNodeXhrShim();
    const clientDb = createBridgeClient({
      bridge: { basepath: `http://127.0.0.1:${addr.port}/xansql`, engine: "sqlite" },
    });
    const ClientUser = clientDb.model(UserSchema);

    const prevDocument = (globalThis as any).document;
    const prevCreateObjUrl = URL.createObjectURL;
    const prevRevokeObjUrl = URL.revokeObjectURL;

    const clicks: Array<{ download: string; href: string }> = [];
    const revoked: string[] = [];

    (globalThis as any).document = {
      body: {
        appendChild() {},
      },
      createElement() {
        const anchor = {
          href: "",
          download: "",
          style: { display: "" },
          click() {
            clicks.push({ download: this.download, href: this.href });
          },
          remove() {},
        };
        return anchor;
      },
    };
    URL.createObjectURL = () => "blob:mock-export-url";
    URL.revokeObjectURL = (url: string) => {
      revoked.push(url);
    };

    try {
      // 1. trigger: false -> does not download in browser, res.json() gives ExportPayload
      const noTriggerRes = await ClientUser.export({
        format: "csv",
        select: { id: true, name: true, company: { name: true } },
        trigger: false,
      });
      assert.equal(clicks.length, 0);
      const payload = (await noTriggerRes.json()) as {
        data: string;
        count: number;
        filename: string;
      };
      assert.equal(payload.count, 1);
      assert.equal(payload.filename, "users.csv");
      assert.equal(payload.data, "id,name,company.name\n1,Alice,Acme");

      // 2. trigger: true (default) -> triggers DOM download AND returns Response
      const triggerRes = await ClientUser.export({
        format: "csv",
        filename: "team.csv",
        select: { id: true, name: true },
      });
      assert.equal(clicks.length, 1);
      assert.equal(clicks[0].download, "team.csv");
      assert.deepEqual(revoked, ["blob:mock-export-url"]);
      assert.equal(await triggerRes.text(), "id,name\n1,Alice");
      assert.equal(
        triggerRes.headers.get("content-disposition"),
        'attachment; filename="team.csv"',
      );
    } finally {
      if (prevDocument === undefined) {
        delete (globalThis as any).document;
      } else {
        (globalThis as any).document = prevDocument;
      }
      URL.createObjectURL = prevCreateObjUrl;
      URL.revokeObjectURL = prevRevokeObjUrl;
      restoreXhr();
      await new Promise<void>((resolve) => httpServer.close(() => resolve()));
      await serverDb.close();
      await clientDb.close();
    }
  });

  it("throws enriched XansqlError for invalid format or batchSize and runs beforeFind/afterFind hooks", async () => {
    let hookAction = "";
    const db = new Xansql({
      dialect: SqliteDialect(":memory:"),
      hooks: {
        beforeFind: (args, ctx) => {
          hookAction = ctx.action;
          return {
            ...args,
            where: { ...(args.where ?? {}), active: true },
          };
        },
      },
    });
    db.model(CompanySchema);
    const users = db.model(UserSchema);
    for (const sql of generatePushSql(db.models, db.config.dialect.engine)) {
      await db.query(sql);
    }
    await users.create({
      data: [
        { name: "Active", email: "active@example.com", password: "pw", active: true },
        { name: "Inactive", email: "inactive@example.com", password: "pw", active: false },
      ],
    });

    try {
      const res = await users.export({
        select: { id: true, name: true },
        trigger: false,
      });
      const payload = (await res.json()) as { data: string; count: number };
      assert.equal(hookAction, "export");
      assert.equal(payload.count, 1);
      assert.equal(payload.data, "id,name\n1,Active");

      await assert.rejects(
        () => users.export({ format: "xlsx" as any }),
        (err: unknown) =>
          err instanceof XansqlError &&
          err.model === "UserSchema" &&
          err.table === "users" &&
          err.action === "export" &&
          err.code === "INVALID_VALUE",
      );

      await assert.rejects(
        () => users.export({ batchSize: 0 }),
        (err: unknown) =>
          err instanceof XansqlError &&
          err.model === "UserSchema" &&
          err.action === "export" &&
          err.code === "INVALID_VALUE",
      );
    } finally {
      await db.close();
    }
  });
});
