import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import Xansql, { Model, XQL } from "../src/index";
import SqliteDialect from "../src/dialect/Sqlite/index";
import { generatePushSql } from "../src/cli/sql/snapshot";
import { runInit } from "../src/cli/commands/init";
import { seedModelWithFaker } from "../src/cli/seed/generator";

describe("Schema-driven Faker seeding (XQLField.seed & xansql seed)", () => {
  it("does not scaffold a legacy seed/ folder during init", async () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "xansql-seed-init-"));
    try {
      await runInit(tmpRoot, "app", { dialect: "sqlite", yes: true });
      const dbDir = path.join(tmpRoot, "app");
      assert.equal(fs.existsSync(path.join(dbDir, "config.ts")), true);
      assert.equal(fs.existsSync(path.join(dbDir, "migrations")), true);
      assert.equal(fs.existsSync(path.join(dbDir, "seed")), false);
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });

  it("generates realistic rows from XQL.seed() aliases, faker paths, arrays, functions, and XQL presets", async () => {
    class OrganizationSchema extends Model {
      table = "organizations";
      schema = {
        id: XQL.id(),
        name: XQL.string().min(2).max(80).seed("company").unique(),
        slug: XQL.slug().unique(),
      };
    }

    class EmployeeSchema extends Model {
      table = "employees";
      schema = {
        id: XQL.id(),
        fullName: XQL.string().min(2).seed("name"),
        city: XQL.string().nullable().seed("location.city"),
        tier: XQL.string().seed(["starter", "pro", "enterprise"] as const),
        code: XQL.string().seed((_faker, i) => `EMP-${100 + i}`).unique(),
        email: XQL.email(),
        phone: XQL.phone(),
        username: XQL.username(),
        password: XQL.password(true),
        website: XQL.url(),
        ipAddress: XQL.ip(),
        externalId: XQL.uuid().unique(),
        role: XQL.role(["admin", "editor", "viewer"] as const),
        age: XQL.number().int().min(21).max(60),
        salary: XQL.number().decimal(10, 2).min(40000).max(120000),
        active: XQL.boolean(),
        tags: XQL.array(XQL.string().max(20)).min(2).max(3),
        profile: XQL.object({
          bio: XQL.string().seed("lorem.sentence"),
          score: XQL.number().int().min(1).max(100),
        }),
        org: XQL.one(OrganizationSchema),
        createdAt: XQL.createdAt(),
        updatedAt: XQL.updatedAt(),
      };
    }

    const db = new Xansql({
      dialect: SqliteDialect(":memory:"),
    });
    const orgs = db.model(OrganizationSchema);
    const employees = db.model(EmployeeSchema);

    for (const sql of generatePushSql(db.models, db.config.dialect.engine)) {
      await db.query(sql);
    }

    try {
      // Auto-seeds missing non-nullable parent OrganizationSchema rows and links EmployeeSchema FK
      const firstResult = await seedModelWithFaker(db, employees, {
        count: 8,
        seed: 123,
      });

      assert.equal(firstResult.table, "employees");
      assert.equal(firstResult.inserted, 8);
      assert.ok((firstResult.parentsSeeded.organizations ?? 0) > 0);

      const allEmployees = await employees.find({
        order: { id: "asc" },
        select: {
          id: true,
          fullName: true,
          city: true,
          tier: true,
          code: true,
          email: true,
          phone: true,
          role: true,
          age: true,
          salary: true,
          active: true,
          tags: true,
          profile: true,
          org: { id: true, name: true },
        },
      });
      assert.equal(allEmployees.length, 8);

      const allOrgs = await orgs.find();
      const orgIds = new Set(allOrgs.map((o) => o.id));

      for (let i = 0; i < allEmployees.length; i++) {
        const emp = allEmployees[i];
        assert.equal(typeof emp.fullName, "string");
        assert.ok(emp.fullName.length >= 2);
        assert.equal(typeof emp.city, "string");
        assert.ok(["starter", "pro", "enterprise"].includes(emp.tier));
        assert.equal(emp.code, `EMP-${100 + i}`);
        assert.match(emp.email, /@/);
        assert.match(emp.phone, /^\+?[0-9]{7,15}$/);
        assert.ok(["admin", "editor", "viewer"].includes(emp.role));
        assert.ok(emp.age >= 21 && emp.age <= 60);
        assert.ok(emp.salary >= 40000 && emp.salary <= 120000);
        assert.equal(typeof emp.active, "boolean");
        assert.ok(Array.isArray(emp.tags) && emp.tags.length >= 2 && emp.tags.length <= 3);
        assert.equal(typeof emp.profile.bio, "string");
        assert.ok(emp.profile.score >= 1 && emp.profile.score <= 100);
        assert.ok(orgIds.has(emp.org.id));
      }

      // Picks existing parents without creating more parent rows when parent already has data
      const secondResult = await seedModelWithFaker(db, employees, {
        count: 4,
        seed: 456,
        reset: true,
      });
      assert.equal(secondResult.inserted, 4);
      assert.equal(secondResult.parentsSeeded.organizations, undefined);
      assert.equal(await employees.count(), 4);
    } finally {
      await db.close();
    }
  });

  it("coerces commerce.price into numbers for XQL.number().seed() and throws clearly on invalid faker path", async () => {
    class ItemSchema extends Model {
      table = "items";
      schema = {
        id: XQL.id(),
        title: XQL.string().seed("title"),
        price: XQL.number().positive().seed("commerce.price"),
      };
    }

    class BrokenSchema extends Model {
      table = "broken";
      schema = {
        id: XQL.id(),
        bad: XQL.string().seed("nonexistent.fakerPath"),
      };
    }

    const db = new Xansql({
      dialect: SqliteDialect(":memory:"),
    });
    const items = db.model(ItemSchema);
    const broken = db.model(BrokenSchema);

    for (const sql of generatePushSql(db.models, db.config.dialect.engine)) {
      await db.query(sql);
    }

    try {
      const res = await seedModelWithFaker(db, items, { count: 3, seed: 9 });
      assert.equal(res.inserted, 3);
      const rows = await items.find();
      assert.equal(rows.length, 3);
      for (const row of rows) {
        assert.equal(typeof row.price, "number");
        assert.ok(row.price >= 0);
      }

      await assert.rejects(
        () => seedModelWithFaker(db, broken, { count: 1 }),
        /Unknown faker seed path "nonexistent\.fakerPath"/,
      );
    } finally {
      await db.close();
    }
  });
});
