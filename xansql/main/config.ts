import SqliteDialect from "xansql/dialect/Sqlite";
import type { XansqlConfig } from "xansql";

const config: XansqlConfig = {
  dialect:
    typeof window === "undefined"
      ? SqliteDialect("./xansql/main/main.sqlite")
      : undefined,
  file: "./uploads",
  bridge: {
    basepath: "/xansql",
    engine: "sqlite",
  },
};

export default config;
