import { XQL, Model } from "xansql";
import UserSchema from "./UserSchema";

class PostSchema extends Model {
  table = "posts";
  schema = {
    id: XQL.id(),
    title: XQL.title(),
    body: XQL.string(2000).nullable(),
    status: XQL.status(["draft", "published", "archived"] as const).default(
      "draft",
    ),
    views: XQL.number().min(0).default(0),
    rating: XQL.number().float().nullable(),
    tags: XQL.array(XQL.string()).default([]),
    cover: XQL.file(10 * 1024 * 1024).nullable(),
    author: XQL.one(UserSchema).onDelete("CASCADE"),
    createdAt: XQL.createdAt(),
    updatedAt: XQL.updatedAt(),
  };

  getUserPost(userId: string) {
    return this.find({ where: { author: userId as any } });
  }
}

export default PostSchema;
