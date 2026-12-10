import Xansql from "xansql";
import config from "./config";

const db = new Xansql(config);

import UserSchema from "./schemas/UserSchema";
import UserMetaSchema from "./schemas/UserMetaSchema";
import PostSchema from "./schemas/PostSchema";

export const UserModel = db.model(UserSchema);
export const UserMetaModel = db.model(UserMetaSchema);
export const PostModel = db.model(PostSchema);

export default db;
