import type Xansql from "xansql";
import { PostModel, UserMetaModel, UserModel } from "../index";

export default async function seed(db: Xansql) {
  console.log(`Seeding database (${db.config.dialect.engine})...`);

  const existing = await UserModel.count();
  if (existing > 0) {
    console.log(`Skipping seed: ${existing} user(s) already exist.`);
    return;
  }

  const [alice] = await UserModel.create({
    data: {
      name: "Alice Rahman",
      email: "alice@xansql.dev",
      role: "admin",
      active: true,
      age: 29,
      creator: null,
    },
  });

  const [bob] = await UserModel.create({
    data: {
      name: "Bob Hasan",
      email: "bob@xansql.dev",
      role: "editor",
      active: true,
      age: 25,
      creator: alice.id,
    },
  });

  await UserModel.create({
    data: {
      name: "Charlie Karim",
      email: "charlie@xansql.dev",
      role: "viewer",
      active: false,
      age: 22,
      creator: alice.id,
    },
  });

  await UserMetaModel.create({
    data: [
      { key: "theme", value: "dark", user: alice.id },
      { key: "timezone", value: "Asia/Dhaka", user: alice.id },
      { key: "theme", value: "light", user: bob.id },
    ],
  });

  await PostModel.create({
    data: [
      {
        title: "Getting Started with Xansql Bridge",
        body: "Run type-safe SQL models in both browser and server using a single schema.",
        status: "published",
        views: 140,
        rating: 4.9,
        tags: ["xansql", "bridge", "sqlite"],
        author: alice.id,
      },
      {
        title: "Relational Queries & Aggregates",
        body: "Filter, sort, paginate, and hydrate one/many relations with Option A select.",
        status: "published",
        views: 85,
        rating: 4.7,
        tags: ["orm", "relations"],
        author: bob.id,
      },
      {
        title: "Draft Architecture Notes",
        body: "Notes on file uploads and encrypted httpseal payloads.",
        status: "draft",
        views: 12,
        rating: 4.2,
        tags: ["draft", "httpseal"],
        author: alice.id,
      },
    ],
  });
}
