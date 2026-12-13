import { spawn } from "node:child_process";
import { resolveDatabases } from "../discovery.js";
import { loadDatabase } from "../loader.js";
import { startStudioServer } from "../studio/server.js";
import { formatDbTag, pc, withSpinner } from "../utils/ui.js";

export type RunStudioOptions = {
  port?: number;
  shard?: string;
  open?: boolean;
};

function openBrowser(url: string): void {
  try {
    if (process.platform === "win32") {
      spawn("cmd", ["/c", "start", "", url], {
        detached: true,
        stdio: "ignore",
      }).unref();
    } else if (process.platform === "darwin") {
      spawn("open", [url], { detached: true, stdio: "ignore" }).unref();
    } else {
      spawn("xdg-open", [url], { detached: true, stdio: "ignore" }).unref();
    }
  } catch {
    // Non-fatal if browser launch is unavailable in headless environments
  }
}

export async function runStudio(
  rootDir: string,
  dbArg?: string,
  options: RunStudioOptions = {},
): Promise<void> {
  const [name] = await resolveDatabases(rootDir, dbArg, {
    actionLabel: "studio",
  });

  const { dir, db } = await loadDatabase(rootDir, name);
  const port = options.port ?? 4567;
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    await db.close();
    throw new Error(`Invalid --port "${options.port}". Expected 0..65535.`);
  }

  const studio = await withSpinner(
    `Starting Xansql Studio for ${pc.bold(name)}...`,
    () =>
      startStudioServer({
        db,
        dbName: name,
        dbDir: dir,
        port,
        defaultShard: options.shard,
      }),
    (srv) =>
      `${formatDbTag(name)} ${pc.green("Xansql Studio running at")} ${pc.cyan(srv.url)}`,
  );

  if (options.open !== false) {
    openBrowser(studio.url);
  }

  console.log(pc.dim("  Press Ctrl+C to stop Studio."));

  await new Promise<void>((resolve) => {
    let closed = false;
    const shutdown = async () => {
      if (closed) return;
      closed = true;
      process.off("SIGINT", shutdown);
      process.off("SIGTERM", shutdown);
      try {
        await studio.close();
      } finally {
        await db.close();
      }
      resolve();
    };
    process.on("SIGINT", shutdown);
    process.on("SIGTERM", shutdown);
  });
}
