-- up
CREATE TABLE IF NOT EXISTS "users" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "name" TEXT NOT NULL,
  "email" TEXT NOT NULL UNIQUE,
  "role" TEXT NOT NULL CHECK ("role" IN ('admin', 'editor', 'viewer')) DEFAULT 'viewer',
  "active" INTEGER NOT NULL DEFAULT 1,
  "age" INTEGER NULL,
  "avatar" TEXT NULL,
  "creator" INTEGER NULL,
  "createdAt" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "fk_users_creator" FOREIGN KEY ("creator") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "idx_users_role" ON "users" ("role");

CREATE INDEX IF NOT EXISTS "idx_users_creator" ON "users" ("creator");

CREATE TABLE IF NOT EXISTS "user_metas" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "key" TEXT NOT NULL,
  "value" TEXT NOT NULL,
  "user" INTEGER NOT NULL,
  CONSTRAINT "fk_user_metas_user" FOREIGN KEY ("user") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "idx_user_metas_key" ON "user_metas" ("key");

CREATE INDEX IF NOT EXISTS "idx_user_metas_user" ON "user_metas" ("user");

CREATE TABLE IF NOT EXISTS "posts" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "title" TEXT NOT NULL,
  "body" TEXT NULL,
  "status" TEXT NOT NULL CHECK ("status" IN ('draft', 'published', 'archived')) DEFAULT 'draft',
  "views" INTEGER NOT NULL DEFAULT 0,
  "rating" REAL NULL,
  "tags" TEXT NOT NULL DEFAULT '[]',
  "cover" TEXT NULL,
  "author" INTEGER NOT NULL,
  "createdAt" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "fk_posts_author" FOREIGN KEY ("author") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "idx_posts_status" ON "posts" ("status");

CREATE INDEX IF NOT EXISTS "idx_posts_author" ON "posts" ("author");

-- down
DROP TABLE IF EXISTS "posts";

DROP TABLE IF EXISTS "user_metas";

DROP TABLE IF EXISTS "users";
