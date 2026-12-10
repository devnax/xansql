import type { Router as ClientRouter } from "httpseal/client";
import type { Router as ServerRouter } from "httpseal/server";
import type Model from "./model/Model.js";
import type { XansqlBridgeAction, XansqlConfig } from "./types.js";

const BRIDGE_ACTIONS = new Set<XansqlBridgeAction>([
  "find",
  "findOne",
  "findById",
  "aggregate",
  "paginate",
  "exists",
  "count",
  "min",
  "max",
  "sum",
  "avg",
  "create",
  "update",
  "delete",
]);

function encodeBytes(bytes: Uint8Array): string {
  if (typeof Buffer !== "undefined") {
    return Buffer.from(bytes).toString("base64");
  }
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function decodeBytes(base64: string): Uint8Array {
  if (typeof Buffer !== "undefined") {
    return new Uint8Array(Buffer.from(base64, "base64"));
  }
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function serializeBridgePayload(value: unknown): unknown {
  if (value instanceof Date) {
    return { __xanType: "Date", value: value.toISOString() };
  }
  if (value instanceof Uint8Array) {
    return { __xanType: "Uint8Array", value: encodeBytes(value) };
  }
  if (Array.isArray(value)) {
    return value.map(serializeBridgePayload);
  }
  if (value && typeof value === "object") {
    const proto = Object.getPrototypeOf(value);
    if (proto === Object.prototype || proto === null) {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(value)) {
        if (v !== undefined) {
          out[k] = serializeBridgePayload(v);
        }
      }
      return out;
    }
  }
  return value;
}

export function deserializeBridgePayload(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(deserializeBridgePayload);
  }
  if (value && typeof value === "object") {
    const rec = value as Record<string, unknown>;
    if (rec.__xanType === "Date" && typeof rec.value === "string") {
      return new Date(rec.value);
    }
    if (rec.__xanType === "Uint8Array" && typeof rec.value === "string") {
      return decodeBytes(rec.value);
    }
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(rec)) {
      out[k] = deserializeBridgePayload(v);
    }
    return out;
  }
  return value;
}

async function loadServerHttpseal(): Promise<typeof import("httpseal/server")> {
  const pkg = "httpseal/server";
  try {
    return await import(/* @vite-ignore */ pkg);
  } catch (err: any) {
    if (err?.code !== "ERR_MODULE_NOT_FOUND") throw err;
    const jitiPkg = "jiti";
    const { createJiti } = await import(/* @vite-ignore */ jitiPkg);
    const jiti = createJiti(process.cwd());
    return (await jiti.import(pkg)) as typeof import("httpseal/server");
  }
}

export class XansqlBridge {
  #server: ServerRouter | null = null;
  #serverPromise: Promise<ServerRouter> | null = null;
  #client: ClientRouter | null = null;
  #clientPromise: Promise<ClientRouter> | null = null;
  #fileRunner: ServerRouter | null = null;
  #fileRunnerPromise: Promise<ServerRouter> | null = null;

  constructor(
    private readonly getConfig: () => XansqlConfig,
    private readonly models: ReadonlyMap<string, Model>,
    readonly isClientBridge: boolean,
  ) {}

  get hasFileStorage(): boolean {
    const config = this.getConfig();
    return Boolean(
      config.file ||
        this.#server ||
        (this.isClientBridge && config.bridge?.basepath),
    );
  }

  async #getClient(): Promise<ClientRouter> {
    if (this.#client) return this.#client;
    if (!this.#clientPromise) {
      this.#clientPromise = (async () => {
        const basepath = this.getConfig().bridge?.basepath;
        if (!basepath) {
          throw new Error("Xansql bridge.basepath is not configured.");
        }
        const { Router } = await import("httpseal/client");
        this.#client = new Router(basepath);
        return this.#client;
      })().catch((err) => {
        this.#clientPromise = null;
        throw err;
      });
    }
    return this.#clientPromise;
  }

  async #getServerFileRouter(): Promise<ServerRouter> {
    if (this.#server) return this.#server;
    if (this.#fileRunner) return this.#fileRunner;
    if (!this.#fileRunnerPromise) {
      this.#fileRunnerPromise = (async () => {
        const fileConfig = this.getConfig().file;
        if (!fileConfig) {
          throw new Error("File config is not configured in Xansql config.");
        }
        const { Router } = await loadServerHttpseal();
        this.#fileRunner = new Router("/", { file: fileConfig });
        return this.#fileRunner;
      })().catch((err) => {
        this.#fileRunnerPromise = null;
        throw err;
      });
    }
    return this.#fileRunnerPromise;
  }

  async call<R = unknown>(
    model: string,
    action: XansqlBridgeAction,
    args?: unknown,
  ): Promise<R> {
    if (!this.isClientBridge) {
      throw new Error("callBridge() is only available in browser bridge mode.");
    }
    const client = await this.#getClient();
    const raw = await client.post("/rpc", {
      body: {
        model,
        action,
        args: serializeBridgePayload(args),
      },
    });
    return deserializeBridgePayload(JSON.parse(raw)) as R;
  }

  async uploadFile(file: File): Promise<string> {
    const config = this.getConfig();
    if (this.isClientBridge && config.bridge?.basepath) {
      const client = await this.#getClient();
      const meta = await client.uploadFile(file);
      return meta.id;
    }
    const router = await this.#getServerFileRouter();
    const meta = await router.uploadFile(file);
    return meta.id;
  }

  async deleteFile(id: string): Promise<void> {
    const config = this.getConfig();
    if (this.isClientBridge && config.bridge?.basepath) {
      const client = await this.#getClient();
      await client.deleteFile(id);
      return;
    }
    const router = await this.#getServerFileRouter();
    await router.deleteFile(id);
  }

  async #executeAction(
    modelName: string,
    action: XansqlBridgeAction,
    rawArgs: unknown,
  ): Promise<unknown> {
    const model = this.models.get(modelName);
    if (!model) {
      throw new Error(`Unknown model "${modelName}".`);
    }

    const args = (rawArgs ?? {}) as Record<string, any>;

    switch (action) {
      case "find":
        return model.find(args);
      case "findOne":
        return model.findOne(args);
      case "findById":
        return model.findById(args.id, args.options);
      case "aggregate":
        return model.aggregate(args as any);
      case "paginate":
        return model.paginate(args as any);
      case "exists":
        return model.exists(args.where, args.options ?? args.debug);
      case "count":
        return model.count(args.where, args.options ?? args.debug);
      case "min":
        return model.min(args.column, args.where, args.options ?? args.debug);
      case "max":
        return model.max(args.column, args.where, args.options ?? args.debug);
      case "sum":
        return model.sum(args.column, args.where, args.options ?? args.debug);
      case "avg":
        return model.avg(args.column, args.where, args.options ?? args.debug);
      case "create":
        return model.create(args as any);
      case "update":
        return model.update(args as any);
      case "delete":
        return model.delete(args as any);
    }
  }

  async serve(request: Request) {
    const config = this.getConfig();
    if (typeof window !== "undefined" || !config.bridge?.basepath) {
      throw new Error(
        "Xansql.serve() requires a server environment and bridge.basepath.",
      );
    }

    if (!this.#server) {
      if (!this.#serverPromise) {
        this.#serverPromise = (async () => {
          const { Router } = await loadServerHttpseal();
          const { basepath, authorized } = config.bridge!;
          const rpcPath = `${basepath.replace(/\/$/, "")}/rpc`;
          const router: ServerRouter = new Router(basepath, {
            file: config.file ?? "./uploads",
            secureCookies: request.url.startsWith("https://"),
          });

          if (authorized) {
            router.use(async (next) => {
              const ctx = router.context();
              const isRpc =
                ctx.pathname === "/rpc" || ctx.url.pathname === rpcPath;
              if (!isRpc && !(await authorized(ctx))) {
                return ctx.error("Forbidden", 403);
              }
              return next();
            });
          }

          router.post("/rpc", async () => {
            const ctx = router.context();
            const body = (await ctx.body()) as {
              model?: unknown;
              action?: unknown;
              args?: unknown;
            };

            if (
              typeof body?.model !== "string" ||
              typeof body?.action !== "string" ||
              !BRIDGE_ACTIONS.has(body.action as XansqlBridgeAction)
            ) {
              return ctx.error("Invalid bridge RPC payload.", 400);
            }

            const action = body.action as XansqlBridgeAction;
            const args = deserializeBridgePayload(body.args);

            if (authorized) {
              const allowed = await authorized(ctx, {
                model: body.model,
                action,
                args,
              });
              if (!allowed) {
                return ctx.error("Forbidden", 403);
              }
            }

            try {
              const res = await this.#executeAction(body.model, action, args);
              return ctx.send(serializeBridgePayload(res));
            } catch (err) {
              const message = err instanceof Error ? err.message : String(err);
              return ctx.error(message, 400);
            }
          });

          this.#server = router;
          return router;
        })().catch((err) => {
          this.#serverPromise = null;
          throw err;
        });
      }
      await this.#serverPromise;
    }

    return await this.#server!.fetch(request);
  }
}
