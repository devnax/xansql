import fs from "node:fs";
import path from "node:path";
import { resolveDatabases } from "../discovery";
import { ensureDir, toSnakePlural } from "../utils/fs";
import { buildModelTemplate } from "../utils/templates";
import { chalk, formatDbTag, pc } from "../utils/ui";

export async function runMakeModel(
  rootDir: string,
  modelName: string,
  dbArg?: string,
): Promise<void> {
  if (!modelName) {
    throw new Error(
      "Model name is required. Example: xansql make:model User [db]",
    );
  }

  const [name] = await resolveDatabases(rootDir, dbArg, {
    actionLabel: "make:model",
  });
  const className = modelName.endsWith("Schema")
    ? modelName
    : `${modelName}Schema`;
  const tableName = toSnakePlural(className);
  const schemasDir = path.join(rootDir, name, "schemas");
  ensureDir(schemasDir);

  const filePath = path.join(schemasDir, `${className}.ts`);
  if (fs.existsSync(filePath)) {
    throw new Error(`Model file already exists: ${filePath}`);
  }

  fs.writeFileSync(filePath, buildModelTemplate(className, tableName), "utf8");
  console.log(
    `${formatDbTag(name)} ${chalk.green("Created")} ${pc.dim(filePath)}`,
  );
}
