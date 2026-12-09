type InferSchema<T> = {
  [K in keyof T]: unknown;
};

class Model {
  schema = {};
  table = "";

  create(data: InferSchema<Partial<this["schema"]>>): Promise<this["schema"]> {
    return Promise.resolve(data as this["schema"]);
  }

  static one(name?: string) {
    return name ?? "";
  }

  static many(name?: string) {
    return name ?? "";
  }
}

export default Model;
