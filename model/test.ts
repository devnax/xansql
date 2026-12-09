import Model from "./index";

class UserSchema extends Model {
  table = "test";
  schema = {
    id: "string",
    name: "string",
  };
}

class UserMetaSchema extends Model {
  table = "test";
  schema = {
    id: "string",
    name: "string",
  };
}

const model = new UserSchema();

model.create({
  id: 1,
  name: "Test Name",
});
