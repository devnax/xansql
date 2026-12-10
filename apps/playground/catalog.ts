import { XQL } from "xansql";
import db, {
  PostModel,
  UserMetaModel,
  UserModel,
} from "../../xansql/main/index";

export type FeatureCategory =
  | "CRUD"
  | "Where & Logic"
  | "Order, Limit & Distinct"
  | "Aggregates & Pagination"
  | "Fields & Validation"
  | "Files & Storage"
  | "Transactions & Security";

export type PlaygroundContext = {
  sampleUserId: number | null;
  samplePostId: number | null;
  searchTerm: string;
  pageNumber: number;
  perPage: number;
  selectedFile: File | null;
  uploadedFileId: string;
  sqlText: string;
  setUploadedFileId: (id: string) => void;
};

export type FeatureTest = {
  id: string;
  category: FeatureCategory;
  title: string;
  description: string;
  code: string;
  needsFile?: boolean;
  expectsError?: boolean;
  run: (ctx: PlaygroundContext) => Promise<unknown>;
};

export const CATEGORIES: FeatureCategory[] = [
  "CRUD",
  "Where & Logic",
  "Order, Limit & Distinct",
  "Aggregates & Pagination",
  "Fields & Validation",
  "Files & Storage",
  "Transactions & Security",
];

function uniqueSuffix() {
  return `${Date.now()}-${Math.floor(Math.random() * 1000)}`;
}

async function ensureUserId(ctx: PlaygroundContext): Promise<number> {
  if (ctx.sampleUserId) return ctx.sampleUserId;
  const first = await UserModel.findOne({
    select: { id: true },
    order: { id: "asc" },
  });
  if (first) return first.id;
  const [created] = await UserModel.create({
    data: {
      name: "Playground User",
      email: `user-${uniqueSuffix()}@xansql.dev`,
      role: "admin",
      active: true,
      age: 28,
    },
  });
  return created.id;
}

export async function seedSampleDataset() {
  const suffix = uniqueSuffix();
  const [alice, bob, carol] = await UserModel.create({
    data: [
      {
        name: "Alice Admin",
        email: `alice-${suffix}@xansql.dev`,
        role: "admin",
        active: true,
        age: 32,
        metas: [
          { key: "theme", value: "dark" },
          { key: "plan", value: "pro" },
        ],
      },
      {
        name: "Bob Editor",
        email: `bob-${suffix}@xansql.dev`,
        role: "editor",
        active: true,
        age: 26,
        metas: [{ key: "theme", value: "light" }],
      },
      {
        name: "Carol Viewer",
        email: `carol-${suffix}@xansql.dev`,
        role: "viewer",
        active: false,
        age: 22,
      },
    ],
    select: { id: true, name: true, email: true, role: true },
  });

  // Self-referential creator link
  await UserModel.update({
    where: { id: bob.id },
    data: { creator: alice.id },
  });

  const posts = await PostModel.create({
    data: [
      {
        title: "Getting Started with Xansql",
        body: "Parameterized queries and relations.",
        status: "published",
        views: 150,
        rating: 4.9,
        tags: ["orm", "sql", "guide"],
        author: alice.id,
      },
      {
        title: "50% Faster Migrations",
        body: "Testing wildcard literal escaping in LIKE.",
        status: "published",
        views: 95,
        rating: 4.5,
        tags: ["migrations", "cli"],
        author: bob.id,
      },
      {
        title: "Draft Notes on Transactions",
        body: "AsyncLocalStorage & Savepoints.",
        status: "draft",
        views: 12,
        rating: null,
        tags: ["tx"],
        author: alice.id,
      },
    ],
    select: { id: true, title: true, status: true, author: true },
  });

  return { users: [alice, bob, carol], posts };
}

export async function clearPlaygroundData() {
  const posts = await PostModel.delete({ where: { id: { gt: 0 } } });
  const metas = await UserMetaModel.delete({ where: { id: { gt: 0 } } });
  const users = await UserModel.delete({ where: { id: { gt: 0 } } });
  return {
    deletedPosts: posts.length,
    deletedMetas: metas.length,
    deletedUsers: users.length,
  };
}

export const FEATURE_TESTS: FeatureTest[] = [
  // ---------------- CRUD ----------------
  {
    id: "crud-create-single",
    category: "CRUD",
    title: "Model.create() — Single Record + Defaults",
    description:
      "Inserts one user with schema defaults (role='viewer', active=true, createdAt, updatedAt).",
    code: `await UserModel.create({
  data: { name: "Single User", email: "single-...@xansql.dev" }
});`,
    run: async () => {
      const s = uniqueSuffix();
      return UserModel.create({
        data: {
          name: "Single User",
          email: `single-${s}@xansql.dev`,
        },
      });
    },
  },
  {
    id: "crud-create-batch",
    category: "CRUD",
    title: "Model.create() — Batch Array Insert",
    description:
      "Inserts multiple rows in a single transactional create() call and returns all inserted records.",
    code: `await UserModel.create({
  data: [
    { name: "Batch A", email: "a@xansql.dev", role: "editor" },
    { name: "Batch B", email: "b@xansql.dev", role: "viewer" },
  ]
});`,
    run: async () => {
      const s = uniqueSuffix();
      return UserModel.create({
        data: [
          { name: "Batch A", email: `batch-a-${s}@xansql.dev`, role: "editor" },
          { name: "Batch B", email: `batch-b-${s}@xansql.dev`, role: "viewer" },
        ],
      });
    },
  },
  {
    id: "crud-create-nested",
    category: "CRUD",
    title: "Model.create() — Nested Many Relations",
    description:
      "Creates a parent User along with nested UserMeta and Post child records in one transaction.",
    code: `await UserModel.create({
  data: {
    name: "Author With Relations",
    email: "author@xansql.dev",
    role: "admin",
    metas: [{ key: "badge", value: "founder" }],
    posts: [{ title: "Nested Post", status: "published", views: 42 }],
  }
});`,
    run: async () => {
      const s = uniqueSuffix();
      return UserModel.create({
        data: {
          name: "Author With Relations",
          email: `nested-${s}@xansql.dev`,
          role: "admin",
          metas: [{ key: "badge", value: "founder" }],
          posts: [{ title: "Nested Post", status: "published", views: 42 }],
        },
      });
    },
  },
  {
    id: "crud-find-relations",
    category: "CRUD",
    title: "Model.find() — Select + One & Many Relations",
    description:
      "Selects specific scalar columns plus nested creator (one), metas (many), and posts (many).",
    code: `await UserModel.find({
  select: {
    id: true, name: true, role: true,
    creator: { id: true, name: true },
    metas: { id: true, key: true, value: true },
    posts: { id: true, title: true, views: true },
  },
  order: { id: "asc" },
});`,
    run: async () =>
      UserModel.find({
        select: {
          id: true,
          name: true,
          role: true,
          creator: { id: true, name: true },
          metas: { id: true, key: true, value: true },
          posts: { id: true, title: true, views: true },
        },
        order: { id: "asc" },
      }),
  },
  {
    id: "crud-find-one",
    category: "CRUD",
    title: "Model.findOne() — Latest Record",
    description:
      "Fetches a single matching row (or null) ordered descending by id.",
    code: `await UserModel.findOne({
  order: { id: "desc" },
  select: { id: true, name: true, email: true, role: true },
});`,
    run: async () =>
      UserModel.findOne({
        order: { id: "desc" },
        select: { id: true, name: true, email: true, role: true },
      }),
  },
  {
    id: "crud-find-by-id",
    category: "CRUD",
    title: "Model.findById() — Primary Key Lookup",
    description:
      "Finds a record by primary key using the target User ID from the toolbar.",
    code: `await UserModel.findById(userId, {
  select: { id: true, name: true, email: true, posts: { id: true, title: true } }
});`,
    run: async (ctx) => {
      const id = await ensureUserId(ctx);
      return UserModel.findById(id, {
        select: {
          id: true,
          name: true,
          email: true,
          posts: { id: true, title: true },
        },
      });
    },
  },
  {
    id: "crud-update-scalar",
    category: "CRUD",
    title: "Model.update() — Scalar + Auto updatedAt",
    description:
      "Updates a user's age & active flag and automatically refreshes updatedAt.",
    code: `await UserModel.update({
  where: { id: userId },
  data: { age: 35, active: true },
});`,
    run: async (ctx) => {
      const id = await ensureUserId(ctx);
      return UserModel.update({
        where: { id },
        data: { age: 35, active: true },
      });
    },
  },
  {
    id: "crud-update-nested",
    category: "CRUD",
    title: "Model.update() — Nested Many Relation",
    description:
      "Updates child UserMeta rows scoped to the parent user via nested update payload.",
    code: `await UserModel.update({
  where: { id: userId },
  data: {
    metas: { data: { value: "updated-from-parent" } }
  },
});`,
    run: async (ctx) => {
      const id = await ensureUserId(ctx);
      return UserModel.update({
        where: { id },
        data: {
          metas: { data: { value: `updated-${Date.now() % 10000}` } },
        },
      });
    },
  },
  {
    id: "crud-delete-cascade",
    category: "CRUD",
    title: "Model.delete() — Cascade & SET NULL",
    description:
      "Creates a temporary user + post, then deletes the user and verifies cascade cleanup.",
    code: `const [u] = await UserModel.create({ ... });
const deleted = await UserModel.delete({ where: { id: u.id } });
const orphanPosts = await PostModel.count({ author: u.id });`,
    run: async () => {
      const s = uniqueSuffix();
      const [u] = await UserModel.create({
        data: {
          name: "Temp Delete User",
          email: `del-${s}@xansql.dev`,
          posts: [{ title: "Cascade Child", status: "draft", views: 0 }],
        },
      });
      const deleted = await UserModel.delete({ where: { id: u.id } });
      const remainingChildPosts = await PostModel.count({ author: u.id });
      return { deleted, remainingChildPosts };
    },
  },

  // ---------------- Where & Logic ----------------
  {
    id: "where-comparisons",
    category: "Where & Logic",
    title: "Comparisons (gt, gte, lt, lte, between)",
    description:
      "Filters posts where views is between 10 and 200 and rating >= 4.0.",
    code: `await PostModel.find({
  where: {
    views: { between: [10, 200] },
    rating: { gte: 4.0 },
  }
});`,
    run: async () =>
      PostModel.find({
        where: {
          views: { between: [10, 200] },
          rating: { gte: 4.0 },
        },
      }),
  },
  {
    id: "where-in-notin-null",
    category: "Where & Logic",
    title: "Set & Null Operators (in, notIn, is, not)",
    description:
      "Finds users with role IN ['admin', 'editor'], role NOT IN ['viewer'], and age IS NOT NULL.",
    code: `await UserModel.find({
  where: {
    role: { in: ["admin", "editor"], notIn: ["viewer"] },
    age: { not: null },
  }
});`,
    run: async () =>
      UserModel.find({
        where: {
          role: { in: ["admin", "editor"], notIn: ["viewer"] },
          age: { not: null },
        },
      }),
  },
  {
    id: "where-strings-like",
    category: "Where & Logic",
    title: "String Predicates & Wildcard Escaping",
    description:
      "Uses contains / startsWith / endsWith with mode: 'insensitive'. Try searching '50%' to verify % is escaped!",
    code: `await PostModel.find({
  where: { title: { contains: searchTerm, mode: "insensitive" } }
});`,
    run: async (ctx) =>
      PostModel.find({
        where: {
          title: {
            contains: ctx.searchTerm || "50%",
            mode: "insensitive",
          },
        },
      }),
  },
  {
    id: "where-logical",
    category: "Where & Logic",
    title: "Logical Combinators (AND, OR, NOT)",
    description: "Combines OR array branches with NOT condition.",
    code: `await UserModel.find({
  where: {
    OR: [{ role: "admin" }, { active: false }],
    NOT: { email: { startsWith: "blocked" } },
  }
});`,
    run: async () =>
      UserModel.find({
        where: {
          OR: [{ role: "admin" }, { active: false }],
          NOT: { email: { startsWith: "blocked" } },
        },
      }),
  },
  {
    id: "where-nested-relations",
    category: "Where & Logic",
    title: "Nested Relation EXISTS Filtering",
    description:
      "Queries Users who have at least one published Post (many EXISTS), and Posts whose author is admin (one EXISTS).",
    code: `const authors = await UserModel.find({
  where: { posts: { status: "published" } },
  select: { id: true, name: true },
});
const adminPosts = await PostModel.find({
  where: { author: { role: "admin" } },
  select: { id: true, title: true, author: { name: true } },
});`,
    run: async () => {
      const [authorsWithPublished, postsByAdmin] = await Promise.all([
        UserModel.find({
          where: { posts: { status: "published" } },
          select: { id: true, name: true },
        }),
        PostModel.find({
          where: { author: { role: "admin" } },
          select: { id: true, title: true, author: { name: true } },
        }),
      ]);
      return { authorsWithPublished, postsByAdmin };
    },
  },

  // ---------------- Order, Limit & Distinct ----------------
  {
    id: "order-relation",
    category: "Order, Limit & Distinct",
    title: "Order by Scalar & One-Relation Column",
    description:
      "Orders Posts by author.name ascending, then views descending.",
    code: `await PostModel.find({
  select: { id: true, title: true, views: true, author: { name: true } },
  order: { author: { name: "asc" }, views: "desc" },
});`,
    run: async () =>
      PostModel.find({
        select: { id: true, title: true, views: true, author: { name: true } },
        order: { author: { name: "asc" }, views: "desc" },
      }),
  },
  {
    id: "limit-nested",
    category: "Order, Limit & Distinct",
    title: "Top-Level & Nested Relation Limits",
    description:
      "Limits parent Users (take: 3) and each user's child posts (take: 1, ordered by views desc).",
    code: `await UserModel.find({
  select: { id: true, name: true, posts: { id: true, title: true, views: true } },
  order: { id: "asc", posts: { views: "desc" } },
  limit: { take: 3, skip: 0, posts: { take: 1 } },
});`,
    run: async () =>
      UserModel.find({
        select: {
          id: true,
          name: true,
          posts: { id: true, title: true, views: true },
        },
        order: { id: "asc", posts: { views: "desc" } },
        limit: { take: 3, skip: 0, posts: { take: 1 } },
      }),
  },
  {
    id: "distinct-with-order",
    category: "Order, Limit & Distinct",
    title: "Distinct Partition + Unselected Order Column",
    description:
      "Returns one user per distinct role ordered by name (even though name is omitted from select).",
    code: `await UserModel.find({
  select: { id: true, role: true },
  distinct: ["role"],
  order: { name: "asc" },
});`,
    run: async () =>
      UserModel.find({
        select: { id: true, role: true },
        distinct: ["role"],
        order: { name: "asc" },
      }),
  },
  {
    id: "group-by-find",
    category: "Order, Limit & Distinct",
    title: "Find with GROUP BY",
    description: "Groups posts by status using find({ group: ['status'] }).",
    code: `await PostModel.find({
  select: { status: true },
  group: ["status"],
  order: { status: "asc" },
});`,
    run: async () =>
      PostModel.find({
        select: { status: true },
        group: ["status"],
        order: { status: "asc" },
      }),
  },

  // ---------------- Aggregates & Pagination ----------------
  {
    id: "agg-grouped",
    category: "Aggregates & Pagination",
    title: "Model.aggregate() — Grouped Metrics",
    description:
      "Computes count, sum, avg, min, max of post views grouped by status.",
    code: `await PostModel.aggregate({
  group: ["status"],
  select: { views: { count: true, sum: true, avg: true, min: true, max: true } },
  order: { status: "asc" },
});`,
    run: async () =>
      PostModel.aggregate({
        group: ["status"],
        select: {
          views: { count: true, sum: true, avg: true, min: true, max: true },
        },
        order: { status: "asc" },
      }),
  },
  {
    id: "agg-helpers",
    category: "Aggregates & Pagination",
    title: "count / exists / min / max / sum / avg Helpers",
    description:
      "Runs every scalar aggregate helper plus an empty-filter check (verifying null vs 0).",
    code: `await Promise.all([
  PostModel.count(),
  UserModel.exists({ role: "admin" }),
  PostModel.min("views"),
  PostModel.max("views"),
  PostModel.sum("views"),
  PostModel.avg("views"),
  PostModel.min("views", { views: { lt: -999 } }), // null
]);`,
    run: async () => {
      const [count, hasAdmin, min, max, sum, avg, emptyMin] = await Promise.all(
        [
          PostModel.count(),
          UserModel.exists({ role: "admin" }),
          PostModel.min("views"),
          PostModel.max("views"),
          PostModel.sum("views"),
          PostModel.avg("views"),
          PostModel.min("views", { views: { lt: -999 } }),
        ],
      );
      return { count, hasAdmin, min, max, sum, avg, emptyMin };
    },
  },
  {
    id: "paginate",
    category: "Aggregates & Pagination",
    title: "Model.paginate() — Page & Metadata",
    description:
      "Paginates users using the page and perpage inputs in the toolbar.",
    code: `await UserModel.paginate({
  page,
  perpage,
  select: { id: true, name: true, email: true, role: true },
  order: { id: "asc" },
});`,
    run: async (ctx) =>
      UserModel.paginate({
        page: ctx.pageNumber,
        perpage: ctx.perPage,
        select: { id: true, name: true, email: true, role: true },
        order: { id: "asc" },
      }),
  },

  // ---------------- Fields & Validation ----------------
  {
    id: "val-client-fields",
    category: "Fields & Validation",
    title: "XQL Field Validators (Client-side)",
    description:
      "Runs XQL.email(), XQL.uuid(), XQL.slug(), XQL.password(true), XQL.object(), and XQL.array() validators directly.",
    code: `XQL.email().validate("ok@xansql.dev", "email");
XQL.password(true).validate("Strong@123", "password");
XQL.object({ tags: XQL.array(XQL.string()).min(1) }).validate({ tags: ["x"] });`,
    run: async () => {
      XQL.email().validate("ok@xansql.dev", "email");
      XQL.uuid().validate("550e8400-e29b-41d4-a716-446655440000", "uuid");
      XQL.slug().validate("xansql-orm-v1", "slug");
      XQL.password(true).validate("Strong@123", "password");
      XQL.object({
        tags: XQL.array(XQL.string()).min(1),
      }).validate({ tags: ["xansql"] }, "meta");
      return {
        valid: true,
        checked: ["email", "uuid", "slug", "password(strong)", "object+array"],
      };
    },
  },
  {
    id: "val-invalid-email",
    category: "Fields & Validation",
    title: "Validation Error — Invalid Email (Expected Error)",
    description:
      "Attempts UserModel.create() with an invalid email to verify schema validation rejects it.",
    code: `await UserModel.create({
  data: { name: "Bad Email", email: "not-an-email" }
});`,
    expectsError: true,
    run: async () =>
      UserModel.create({
        data: { name: "Bad Email", email: "not-an-email" },
      }),
  },
  {
    id: "val-invalid-enum",
    category: "Fields & Validation",
    title: "Validation Error — Invalid Enum (Expected Error)",
    description:
      "Attempts UserModel.create() with an unknown role outside ['admin','editor','viewer'].",
    code: `await UserModel.create({
  data: { name: "Bad Role", email: "role@xansql.dev", role: "supergod" as any }
});`,
    expectsError: true,
    run: async () =>
      UserModel.create({
        data: {
          name: "Bad Role",
          email: `role-${uniqueSuffix()}@xansql.dev`,
          role: "supergod" as any,
        },
      }),
  },
  {
    id: "val-invalid-fk",
    category: "Fields & Validation",
    title: "Validation Error — Invalid Foreign Key (Expected Error)",
    description:
      "Attempts PostModel.create() with a non-positive foreign key to test XQL.one validation.",
    code: `await PostModel.create({
  data: { title: "Orphan", author: 0 }
});`,
    expectsError: true,
    run: async () =>
      PostModel.create({
        data: { title: "Orphan", author: 0 },
      }),
  },

  // ---------------- Files & Storage ----------------
  {
    id: "file-upload",
    category: "Files & Storage",
    title: "db.uploadFile() — Encrypted Chunked Upload",
    description:
      "Uploads the selected file (or a generated sample .txt file) via httpseal and stores its file ID.",
    code: `const fileId = await db.uploadFile(file);`,
    needsFile: true,
    run: async (ctx) => {
      const file =
        ctx.selectedFile ??
        new File(
          [`Xansql playground sample @ ${new Date().toISOString()}`],
          "sample.txt",
          {
            type: "text/plain",
          },
        );
      const id = await db.uploadFile(file);
      ctx.setUploadedFileId(id);
      return {
        uploadedId: id,
        name: file.name,
        size: file.size,
        type: file.type,
      };
    },
  },
  {
    id: "file-delete",
    category: "Files & Storage",
    title: "db.deleteFile() — Remove Uploaded File",
    description: "Deletes the last uploaded file ID from disk storage.",
    code: `await db.deleteFile(uploadedFileId);`,
    run: async (ctx) => {
      if (!ctx.uploadedFileId) {
        throw new Error("Upload a file first using db.uploadFile().");
      }
      const deletedId = ctx.uploadedFileId;
      await db.deleteFile(deletedId);
      ctx.setUploadedFileId("");
      return { deletedId };
    },
  },
  {
    id: "file-model-attach",
    category: "Files & Storage",
    title: "Model.create() + Model.delete() with File Column",
    description:
      "Creates a Post with a cover File (auto-uploaded by client bridge), then deletes the Post and verifies file cleanup.",
    code: `const [post] = await PostModel.create({
  data: { title: "With Cover", author: userId, cover: file }
});
await PostModel.delete({ where: { id: post.id } });`,
    run: async (ctx) => {
      const authorId = await ensureUserId(ctx);
      const cover =
        ctx.selectedFile ??
        new File(["cover-bytes"], "cover.txt", { type: "text/plain" });
      const [created] = await PostModel.create({
        data: {
          title: "File Lifecycle Post",
          status: "published",
          author: authorId,
          cover,
        },
      });
      const deleted = await PostModel.delete({ where: { id: created.id } });
      return { createdCover: created.cover, deleted };
    },
  },

  // ---------------- Transactions & Security ----------------
  {
    id: "tx-server-commit",
    category: "Transactions & Security",
    title: "db.transaction() — Server Commit",
    description:
      "Calls /api/server/tx-test (commit) creating User + UserMeta atomically inside db.transaction().",
    code: `await db.transaction(async () => {
  const [u] = await UserModel.create({ ... });
  await UserMetaModel.create({ data: { key: "tx", value: "committed", user: u.id } });
});`,
    run: async () => {
      const r = await fetch("/api/server/tx-test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "commit" }),
      });
      return r.json();
    },
  },
  {
    id: "tx-server-rollback",
    category: "Transactions & Security",
    title: "db.transaction() — Server Rollback",
    description:
      "Calls /api/server/tx-test (rollback) throwing inside db.transaction() and verifying user count is unchanged.",
    code: `await db.transaction(async () => {
  await UserModel.create({ ... });
  throw new Error("Simulated failure");
});`,
    run: async () => {
      const r = await fetch("/api/server/tx-test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "rollback" }),
      });
      return r.json();
    },
  },
  {
    id: "sec-raw-sql-blocked",
    category: "Transactions & Security",
    title: "Bridge Security — Raw db.query() Blocked on Client",
    description:
      "Verifies browser client cannot execute arbitrary raw SQL via db.query() or POST /xansql/query.",
    code: `await db.query("SELECT * FROM users"); // throws in browser bridge`,
    expectsError: true,
    run: async () => db.query("SELECT * FROM users"),
  },
  {
    id: "sec-replica-vs-primary",
    category: "Transactions & Security",
    title: "Read Replica vs Primary Override (check server logs)",
    description:
      "Runs a default read (routes to replica) and a { primary: true } read (forces primary). Check server console for [xansql:sqlite:replica] vs [xansql:sqlite:primary].",
    code: `const fromReplica = await UserModel.find({ limit: { take: 2 } });
const fromPrimary = await UserModel.find({ limit: { take: 2 }, primary: true });`,
    run: async () => {
      const [fromReplica, fromPrimary] = await Promise.all([
        UserModel.find({
          select: { id: true, name: true },
          limit: { take: 2 },
        }),
        UserModel.find({
          select: { id: true, name: true },
          limit: { take: 2 },
          primary: true,
        }),
      ]);
      return { fromReplica, fromPrimary };
    },
  },
  {
    id: "sec-server-sql-inspector",
    category: "Transactions & Security",
    title: "Server SQL Inspector (SELECT / PRAGMA)",
    description:
      "Runs the read-only SQL query from the toolbar against /api/server/query.",
    code: `fetch("/api/server/query", { method: "POST", body: JSON.stringify({ sql }) })`,
    run: async (ctx) => {
      const r = await fetch("/api/server/query", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sql: ctx.sqlText }),
      });
      const json = await r.json();
      if (!r.ok || !json.ok) {
        throw new Error(json.error ?? "Query failed");
      }
      return json;
    },
  },
];
