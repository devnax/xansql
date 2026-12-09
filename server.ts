import { serve } from "xanix/server";
import express from "express";
import Xansql from "./src/Xansql";
import SqliteDialect from "./src/dialect/Sqlite";
import Model from "./src/model/Model";
import XQL from "./src/model/fields";
const app = express();
const port = 3000;

const db = new Xansql({
  dialect: SqliteDialect(),
});

class UserSchema extends Model {
  table = "users";
  schema = {
    id: XQL.id(),
    name: XQL.string(),
    creator: XQL.one(UserSchema).column("creators"),
    creators: XQL.many(UserSchema, "creator"),
    metas: XQL.many(UserMetaSchema, "meta"),
  };
}

class UserMetaSchema extends Model {
  table = "user_metas";
  schema = {
    id: XQL.id(),
    user: XQL.one(UserSchema).column("name"),
    meta: XQL.string(),
  };
}

const UserModel = db.model(UserSchema);
const UserMetaModel = db.model(UserMetaSchema);

const data = await UserModel.create({
  data: {
    name: "John Doe",
    id: 1,
  },
});

const meta = await UserMetaModel.create({
  data: {
    user: 1,
    meta: "Some meta information",
  },
});

app.get("/execute", async () => {});

app.use(serve);
app.listen(port, () => {
  console.log(`Server is running on http://localhost:${port}`);
});
