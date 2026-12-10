import { XQL, Model } from "xansql";
import PostSchema from "./PostSchema";
import UserMetaSchema from "./UserMetaSchema";

class UserSchema extends Model {
  table = "users";
  schema = {
    id: XQL.id(),
    name: XQL.name(),
    email: XQL.email().unique(),
    role: XQL.role(["admin", "editor", "viewer"] as const).default("viewer"),
    active: XQL.boolean().default(true),
    age: XQL.number().min(1).max(150).nullable(),
    avatar: XQL.photo(5 * 1024 * 1024).nullable(),
    creator: XQL.one(UserSchema).nullable().onDelete("SET NULL"),
    creators: XQL.many(UserSchema, "creator"),
    metas: XQL.many(UserMetaSchema, "user"),
    posts: XQL.many(PostSchema, "author"),
    createdAt: XQL.createdAt(),
    updatedAt: XQL.updatedAt(),
  };
}

export default UserSchema;
