import { XQL, Model } from "xansql";
import UserSchema from "./UserSchema";

class UserMetaSchema extends Model {
  table = "user_metas";
  schema = {
    id: XQL.id(),
    key: XQL.key(),
    value: XQL.value(),
    user: XQL.one(UserSchema).onDelete("CASCADE"),
  };
}

export default UserMetaSchema;
