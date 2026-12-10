import type { IncomingMessage, Server as HttpServer } from "node:http";
import { XansqlError } from "../XansqlError.js";
import { collectModelTables, stableSerialize } from "../cache/index.js";
import {
  deserializeBridgePayload,
  serializeBridgePayload,
} from "../bridge.js";
import type Model from "../model/Model.js";
import type {
  XansqlRealtimeAdapter,
  XansqlRealtimeConfig,
  XansqlRealtimeEvent,
  XansqlRealtimeQueryOption,
  XansqlRealtimeTransport,
  XansqlShardKey,
} from "../types.js";

export type RealtimeReadAction = "find" | "findOne" | "findById" | "paginate";
export type RealtimeWriteAction = "create" | "update" | "delete" | "emit";

type MinimalWebSocket = {
  readyState: number;
  send: (data: string) => void;
  close: (code?: number, reason?: string) => void;
  on: (event: string, listener: (...args: any[]) => void) => void;
};

type MinimalWebSocketServer = {
  on: (event: string, listener: (...args: any[]) => void) => void;
  close: (cb?: (err?: Error) => void) => void;
};

export type NormalizedRealtimeConfig = {
  enabled: boolean;
  transport: XansqlRealtimeTransport;
  path: string;
  url?: string;
  port?: number;
  debounceMs: number;
  adapter?: XansqlRealtimeAdapter;
};

type BucketSubscriber =
  | {
      kind: "local";
      id: string;
      customBucket?: string;
      onUpdate: (data: any, event: XansqlRealtimeEvent) => void;
      onError?: (error: unknown) => void;
      cleanupSignal?: () => void;
    }
  | {
      kind: "sse";
      id: string;
      clientId: string;
      customBucket?: string;
    }
  | {
      kind: "ws";
      id: string;
      clientId: string;
      customBucket?: string;
    };

type RealtimeBucket = {
  key: string;
  customBuckets: Set<string>;
  model: Model;
  action: RealtimeReadAction;
  id?: number | string;
  queryArgs: Record<string, unknown>;
  shardId: string | null;
  deps: Set<string>;
  subscribers: Map<string, BucketSubscriber>;
  pendingTimer: ReturnType<typeof setTimeout> | null;
  pendingTables: Set<string>;
  pendingAction: RealtimeWriteAction;
  refreshing: Promise<void> | null;
  needsFollowUp: boolean;
};

type SseConnection = {
  clientId: string;
  controller: ReadableStreamDefaultController<Uint8Array>;
  heartbeat: ReturnType<typeof setInterval>;
  signalCleanup?: () => void;
};

type ClientSubscriptionEntry = {
  subscriptionId: string;
  bucket?: string;
  model: string;
  queryAction: RealtimeReadAction;
  id?: number | string;
  queryArgs: Record<string, unknown>;
  onUpdate: (data: any, event: XansqlRealtimeEvent) => void;
  onError?: (error: unknown) => void;
  cleanupSignal?: () => void;
};

type AdapterMessage = {
  sourceId: string;
  tables: string[];
  action: RealtimeWriteAction;
  shardId: string | null;
  bucket?: string;
};

const REALTIME_ADAPTER_CHANNEL = "xansql:realtime:changes";
const DEFAULT_DEBOUNCE_MS = 10;
const SSE_HEARTBEAT_MS = 25_000;
const MAX_PENDING_CLIENT_FRAMES = 64;

function randomId(): string {
  const g = globalThis as { crypto?: { randomUUID?: () => string } };
  if (typeof g.crypto?.randomUUID === "function") {
    return g.crypto.randomUUID();
  }
  return `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
}

function normalizePath(rawPath?: string): string {
  const p = (rawPath ?? "/realtime").trim() || "/realtime";
  return p.startsWith("/") ? p : `/${p}`;
}

export function normalizeRealtimeConfig(
  config?: XansqlRealtimeConfig,
): NormalizedRealtimeConfig {
  if (!config) {
    return {
      enabled: false,
      transport: "sse",
      path: "/realtime",
      debounceMs: DEFAULT_DEBOUNCE_MS,
    };
  }
  if (config === true) {
    return {
      enabled: true,
      transport: "sse",
      path: "/realtime",
      debounceMs: DEFAULT_DEBOUNCE_MS,
    };
  }
  return {
    enabled: true,
    transport: config.transport ?? (config.port !== undefined ? "ws" : "sse"),
    path: normalizePath(config.path),
    url: config.url,
    port: config.port,
    debounceMs:
      typeof config.debounceMs === "number" && config.debounceMs >= 0
        ? Math.floor(config.debounceMs)
        : DEFAULT_DEBOUNCE_MS,
    adapter: config.adapter,
  };
}

export function stripRealtimeOption<T extends Record<string, unknown> | undefined>(
  args: T,
): T {
  if (!args || typeof args !== "object" || !("realtime" in args)) {
    return args;
  }
  const { realtime: _realtime, ...rest } = args as Record<string, unknown>;
  return rest as T;
}

export function buildRealtimeBucketKey(
  table: string,
  action: RealtimeReadAction,
  queryArgs: Record<string, unknown>,
  id: number | string | undefined,
  shardId: string | null,
): string {
  const scope = shardId !== null ? `shard=${shardId}:` : "";
  const payload =
    id !== undefined ? { __id: id, ...queryArgs } : { ...queryArgs };
  return `${scope}${table}:${action}:${stableSerialize(payload)}`;
}

async function runReadAction(
  model: Model,
  action: RealtimeReadAction,
  queryArgs: Record<string, unknown>,
  id?: number | string,
): Promise<unknown> {
  const safeArgs = {
    ...queryArgs,
    cache: false,
  };
  switch (action) {
    case "find":
      return model.find(safeArgs as any);
    case "findOne":
      return model.findOne(safeArgs as any);
    case "findById":
      return model.findById(id as number | string, safeArgs as any);
    case "paginate":
      return model.paginate(safeArgs as any);
  }
}

export type RealtimeBridgeRpcCaller = <R = unknown>(
  model: string,
  action: "subscribe" | "unsubscribe",
  args?: unknown,
) => Promise<R>;

export type RealtimeShardRunner = <T>(
  shard: XansqlShardKey | undefined,
  fn: () => Promise<T>,
) => Promise<T>;

export class XansqlRealtime {
  readonly config: NormalizedRealtimeConfig;
  readonly #models: ReadonlyMap<string, Model>;
  readonly #isBridgeClient: boolean;
  readonly #runWithShard: RealtimeShardRunner;
  readonly #hasAuthGuard: () => boolean;
  readonly #basepathGetter: () => string | undefined;

  // Server bucket & transport state
  readonly #buckets = new Map<string, RealtimeBucket>();
  readonly #subToBucket = new Map<string, string>();
  readonly #clientTokens = new Map<string, string>();
  readonly #clientSubs = new Map<string, Set<string>>();
  readonly #sseClients = new Map<string, SseConnection>();
  readonly #wsClients = new Map<string, Set<MinimalWebSocket>>();
  readonly #pendingClientFrames = new Map<string, string[]>();
  readonly #ownedWsServers = new Set<MinimalWebSocketServer>();
  #autoWsPromise: Promise<void> | null = null;
  #adapterUnsubscribe: (() => Promise<void> | void) | null = null;
  #adapterInitPromise: Promise<void> | null = null;
  readonly #instanceId = randomId();

  // Client bridge state
  readonly #clientId = randomId();
  #streamToken: string | null = null;
  readonly #clientRegistry = new Map<string, ClientSubscriptionEntry>();
  #sseAbort: AbortController | null = null;
  #sseLoopPromise: Promise<void> | null = null;
  #clientWs: MinimalWebSocket | WebSocket | null = null;
  #clientWsPromise: Promise<void> | null = null;
  #clientReconnectTimer: ReturnType<typeof setTimeout> | null = null;
  #closed = false;

  constructor(
    rawConfig: XansqlRealtimeConfig | undefined,
    models: ReadonlyMap<string, Model>,
    isBridgeClient: boolean,
    runWithShard: RealtimeShardRunner,
    hasAuthGuard: () => boolean,
    basepathGetter: () => string | undefined,
  ) {
    this.config = normalizeRealtimeConfig(rawConfig);
    this.#models = models;
    this.#isBridgeClient = isBridgeClient;
    this.#runWithShard = runWithShard;
    this.#hasAuthGuard = hasAuthGuard;
    this.#basepathGetter = basepathGetter;
  }

  get enabled(): boolean {
    return this.config.enabled;
  }

  get transport(): XansqlRealtimeTransport {
    return this.config.transport;
  }

  get path(): string {
    return this.config.path;
  }

  get clientId(): string {
    return this.#clientId;
  }

  get bucketCount(): number {
    return this.#buckets.size;
  }

  assertEnabled(): void {
    if (!this.config.enabled) {
      throw new XansqlError(
        "Realtime is not enabled. Set realtime: true or provide a realtime config in Xansql.",
        { code: "CONFIG_ERROR" },
      );
    }
  }

  async ensureAdapterSubscribed(): Promise<void> {
    if (!this.config.enabled || !this.config.adapter || this.#isBridgeClient) {
      return;
    }
    if (this.#adapterUnsubscribe) return;
    if (!this.#adapterInitPromise) {
      this.#adapterInitPromise = Promise.resolve()
        .then(async () => {
          const unsub = await this.config.adapter!.subscribe(
            REALTIME_ADAPTER_CHANNEL,
            (raw) => {
              try {
                const parsed = JSON.parse(raw) as AdapterMessage;
                if (!parsed || parsed.sourceId === this.#instanceId) return;
                if (parsed.bucket) {
                  void this.dispatchBucketOrTable(
                    parsed.bucket,
                    parsed.shardId ?? null,
                    false,
                  );
                } else if (Array.isArray(parsed.tables)) {
                  void this.dispatchTablesChanged(
                    parsed.tables,
                    parsed.action,
                    parsed.shardId ?? null,
                    false,
                  );
                }
              } catch {
                // Ignore malformed adapter messages
              }
            },
          );
          if (typeof unsub === "function") {
            this.#adapterUnsubscribe = unsub;
          }
        })
        .catch(() => {
          this.#adapterInitPromise = null;
        });
    }
    await this.#adapterInitPromise;
  }

  async ensureAutoWsServer(): Promise<void> {
    if (
      !this.config.enabled ||
      this.#isBridgeClient ||
      this.config.transport !== "ws" ||
      this.config.port === undefined ||
      this.#ownedWsServers.size > 0
    ) {
      return;
    }
    if (!this.#autoWsPromise) {
      this.#autoWsPromise = this.attachWebSocket({
        port: this.config.port,
        path: this.config.path,
      }).then(() => undefined);
    }
    await this.#autoWsPromise;
  }

  // ---------------- Server Bucket Subscription ----------------

  private registerBucketSubscription(params: {
    model: Model;
    action: RealtimeReadAction;
    queryArgs: Record<string, unknown>;
    id?: number | string;
    shardId: string | null;
    subscriber: BucketSubscriber;
  }): { subscriptionId: string; bucket: string } {
    const cleanArgs = stripRealtimeOption(params.queryArgs) ?? {};
    const key = buildRealtimeBucketKey(
      params.model.table,
      params.action,
      cleanArgs,
      params.id,
      params.shardId,
    );

    let bucket = this.#buckets.get(key);
    if (!bucket) {
      bucket = {
        key,
        customBuckets: new Set<string>(),
        model: params.model,
        action: params.action,
        id: params.id,
        queryArgs: cleanArgs,
        shardId: params.shardId,
        deps: collectModelTables(params.model, cleanArgs),
        subscribers: new Map(),
        pendingTimer: null,
        pendingTables: new Set(),
        pendingAction: "update",
        refreshing: null,
        needsFollowUp: false,
      };
      this.#buckets.set(key, bucket);
    }

    if (params.subscriber.customBucket) {
      bucket.customBuckets.add(params.subscriber.customBucket);
    }
    bucket.subscribers.set(params.subscriber.id, params.subscriber);
    this.#subToBucket.set(params.subscriber.id, key);

    if (params.subscriber.kind !== "local") {
      let set = this.#clientSubs.get(params.subscriber.clientId);
      if (!set) {
        set = new Set();
        this.#clientSubs.set(params.subscriber.clientId, set);
      }
      set.add(params.subscriber.id);
    }

    return {
      subscriptionId: params.subscriber.id,
      bucket: params.subscriber.customBucket ?? key,
    };
  }

  subscribeLocal(params: {
    model: Model;
    action: RealtimeReadAction;
    queryArgs: Record<string, unknown>;
    id?: number | string;
    shardId: string | null;
    option: XansqlRealtimeQueryOption<any>;
  }): () => void {
    this.assertEnabled();
    void this.ensureAdapterSubscribed();
    void this.ensureAutoWsServer();

    if (params.option.signal?.aborted) {
      return () => {};
    }

    const subId = randomId();
    const signal = params.option.signal;
    const onAbort = () => {
      this.unsubscribeById(subId);
    };
    signal?.addEventListener("abort", onAbort, { once: true });

    this.registerBucketSubscription({
      model: params.model,
      action: params.action,
      queryArgs: params.queryArgs,
      id: params.id,
      shardId: params.shardId,
      subscriber: {
        kind: "local",
        id: subId,
        customBucket: params.option.bucket,
        onUpdate: params.option.onUpdate,
        onError: params.option.onError,
        cleanupSignal: signal
          ? () => signal.removeEventListener("abort", onAbort)
          : undefined,
      },
    });

    return () => {
      this.unsubscribeById(subId);
    };
  }

  registerRemoteSubscription(params: {
    clientId: string;
    subscriptionId?: string;
    modelName: string;
    action: RealtimeReadAction;
    queryArgs: Record<string, unknown>;
    id?: number | string;
    shardId: string | null;
    bucket?: string;
    transport?: "sse" | "ws";
  }): { subscriptionId: string; bucket: string; streamToken: string } {
    this.assertEnabled();
    void this.ensureAdapterSubscribed();
    void this.ensureAutoWsServer();

    const model = this.#models.get(params.modelName);
    if (!model) {
      throw new XansqlError(`Unknown model "${params.modelName}".`, {
        code: "UNKNOWN_MODEL",
        model: params.modelName,
        action: "subscribe",
      });
    }

    let token = this.#clientTokens.get(params.clientId);
    if (!token) {
      token = randomId();
      this.#clientTokens.set(params.clientId, token);
    }

    const subId = params.subscriptionId || randomId();
    if (this.#subToBucket.has(subId)) {
      this.unsubscribeById(subId);
    }

    const res = this.registerBucketSubscription({
      model,
      action: params.action,
      queryArgs: params.queryArgs,
      id: params.id,
      shardId: params.shardId,
      subscriber: {
        kind: params.transport ?? (this.config.transport === "ws" ? "ws" : "sse"),
        id: subId,
        clientId: params.clientId,
        customBucket: params.bucket,
      },
    });

    return {
      ...res,
      streamToken: token,
    };
  }

  unsubscribeById(subId: string): boolean {
    const bucketKey = this.#subToBucket.get(subId);
    if (!bucketKey) return false;
    this.#subToBucket.delete(subId);

    const bucket = this.#buckets.get(bucketKey);
    if (!bucket) return true;

    const sub = bucket.subscribers.get(subId);
    if (sub) {
      if (sub.kind === "local") {
        sub.cleanupSignal?.();
      } else {
        this.#clientSubs.get(sub.clientId)?.delete(subId);
      }
      bucket.subscribers.delete(subId);
    }

    if (bucket.subscribers.size === 0) {
      if (bucket.pendingTimer !== null) {
        clearTimeout(bucket.pendingTimer);
        bucket.pendingTimer = null;
      }
      this.#buckets.delete(bucketKey);
    }
    return true;
  }

  unsubscribe(bucketOrAll?: string): number {
    let removed = 0;
    if (!bucketOrAll) {
      for (const id of [...this.#subToBucket.keys()]) {
        if (this.unsubscribeById(id)) removed++;
      }
      for (const id of [...this.#clientRegistry.keys()]) {
        if (this.unsubscribeClientSubscription(id)) removed++;
      }
      return removed;
    }

    for (const [subId, bucketKey] of [...this.#subToBucket.entries()]) {
      const bucket = this.#buckets.get(bucketKey);
      const sub = bucket?.subscribers.get(subId);
      if (
        bucketKey === bucketOrAll ||
        bucket?.customBuckets.has(bucketOrAll) ||
        sub?.customBucket === bucketOrAll ||
        bucket?.model.table === bucketOrAll
      ) {
        if (this.unsubscribeById(subId)) removed++;
      }
    }

    for (const [subId, entry] of [...this.#clientRegistry.entries()]) {
      if (entry.bucket === bucketOrAll || entry.model === bucketOrAll) {
        if (this.unsubscribeClientSubscription(subId)) removed++;
      }
    }

    return removed;
  }

  // ---------------- Write Notification & Bucket Refresh ----------------

  async onTablesChanged(
    changes: Array<{ table: string; action: RealtimeWriteAction }>,
    shardId: string | null,
  ): Promise<void> {
    if (!this.config.enabled || changes.length === 0) return;

    const groupedByAction = new Map<RealtimeWriteAction, Set<string>>();
    for (const change of changes) {
      let set = groupedByAction.get(change.action);
      if (!set) {
        set = new Set();
        groupedByAction.set(change.action, set);
      }
      set.add(change.table);
    }

    for (const [action, tables] of groupedByAction.entries()) {
      await this.dispatchTablesChanged([...tables], action, shardId, true);
    }
  }

  async emit(bucketOrTable: string, shardId: string | null = null): Promise<void> {
    this.assertEnabled();
    await this.dispatchBucketOrTable(bucketOrTable, shardId, true);
  }

  private async dispatchBucketOrTable(
    target: string,
    shardId: string | null,
    publishToAdapter: boolean,
  ): Promise<void> {
    if (publishToAdapter && this.config.adapter) {
      const msg: AdapterMessage = {
        sourceId: this.#instanceId,
        tables: [],
        action: "emit",
        shardId,
        bucket: target,
      };
      await this.config.adapter.publish(
        REALTIME_ADAPTER_CHANNEL,
        JSON.stringify(msg),
      );
    }

    const jobs: Promise<void>[] = [];
    for (const bucket of this.#buckets.values()) {
      const matchesShard =
        shardId === null || bucket.shardId === shardId;
      const matchesTarget =
        bucket.key === target ||
        bucket.customBuckets.has(target) ||
        bucket.deps.has(target);
      if (matchesShard && matchesTarget) {
        jobs.push(this.scheduleBucketRefresh(bucket, [target], "emit"));
      }
    }
    await Promise.all(jobs);
  }

  private async dispatchTablesChanged(
    tables: string[],
    action: RealtimeWriteAction,
    shardId: string | null,
    publishToAdapter: boolean,
  ): Promise<void> {
    if (publishToAdapter && this.config.adapter) {
      const msg: AdapterMessage = {
        sourceId: this.#instanceId,
        tables,
        action,
        shardId,
      };
      await this.config.adapter.publish(
        REALTIME_ADAPTER_CHANNEL,
        JSON.stringify(msg),
      );
    }

    const changedSet = new Set(tables);
    const jobs: Promise<void>[] = [];
    for (const bucket of this.#buckets.values()) {
      if (bucket.shardId !== shardId) continue;
      let intersects = false;
      for (const dep of bucket.deps) {
        if (changedSet.has(dep)) {
          intersects = true;
          break;
        }
      }
      if (intersects) {
        jobs.push(this.scheduleBucketRefresh(bucket, tables, action));
      }
    }
    await Promise.all(jobs);
  }

  private scheduleBucketRefresh(
    bucket: RealtimeBucket,
    tables: string[],
    action: RealtimeWriteAction,
  ): Promise<void> {
    for (const t of tables) bucket.pendingTables.add(t);
    bucket.pendingAction = action;

    if (this.config.debounceMs === 0) {
      return this.triggerBucketRefresh(bucket);
    }

    if (bucket.pendingTimer !== null) {
      clearTimeout(bucket.pendingTimer);
    }

    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        if (bucket.pendingTimer === timer) {
          bucket.pendingTimer = null;
        }
        void this.triggerBucketRefresh(bucket).finally(resolve);
      }, this.config.debounceMs);
      timer.unref?.();
      bucket.pendingTimer = timer;
    });
  }

  private triggerBucketRefresh(bucket: RealtimeBucket): Promise<void> {
    if (bucket.refreshing) {
      bucket.needsFollowUp = true;
      return bucket.refreshing;
    }

    const run = async () => {
      do {
        bucket.needsFollowUp = false;
        if (bucket.subscribers.size === 0 || this.#closed) return;

        const triggeredTables = [...bucket.pendingTables];
        const action = bucket.pendingAction;
        bucket.pendingTables.clear();

        try {
          const data = await this.#runWithShard(
            bucket.shardId ?? undefined,
            () =>
              runReadAction(
                bucket.model,
                bucket.action,
                bucket.queryArgs,
                bucket.id,
              ),
          );

          const baseEvent = {
            model: bucket.model.constructor.name,
            table: bucket.model.table,
            action,
            tables:
              triggeredTables.length > 0
                ? triggeredTables
                : [bucket.model.table],
            shard: bucket.shardId,
            timestamp: Date.now(),
          };

          for (const sub of [...bucket.subscribers.values()]) {
            const event: XansqlRealtimeEvent = {
              ...baseEvent,
              bucket: sub.customBucket ?? bucket.key,
            };

            if (sub.kind === "local") {
              try {
                sub.onUpdate(data, event);
              } catch (err) {
                sub.onError?.(err);
              }
            } else {
              const frame = JSON.stringify(
                serializeBridgePayload({
                  type: "update",
                  subscriptionId: sub.id,
                  bucket: event.bucket,
                  data,
                  event,
                }),
              );
              this.pushToRemoteClient(sub.clientId, sub.kind, frame);
            }
          }
        } catch (err) {
          for (const sub of [...bucket.subscribers.values()]) {
            if (sub.kind === "local") {
              sub.onError?.(err);
            } else {
              const message =
                err instanceof Error ? err.message : String(err);
              const frame = JSON.stringify({
                type: "error",
                subscriptionId: sub.id,
                message,
              });
              this.pushToRemoteClient(sub.clientId, sub.kind, frame);
            }
          }
        }
      } while (bucket.needsFollowUp && !this.#closed);
    };

    const promise = run().finally(() => {
      if (bucket.refreshing === promise) {
        bucket.refreshing = null;
      }
    });
    bucket.refreshing = promise;
    return promise;
  }

  private pushToRemoteClient(
    clientId: string,
    kind: "sse" | "ws",
    frameJson: string,
  ): void {
    if (kind === "sse") {
      const sse = this.#sseClients.get(clientId);
      if (sse) {
        try {
          const encoded = new TextEncoder().encode(
            `event: xansql\ndata: ${frameJson}\n\n`,
          );
          sse.controller.enqueue(encoded);
        } catch {
          this.disconnectClient(clientId);
        }
        return;
      }
    } else {
      const sockets = this.#wsClients.get(clientId);
      if (sockets && sockets.size > 0) {
        for (const ws of sockets) {
          if (ws.readyState === 1) {
            ws.send(frameJson);
          }
        }
        return;
      }
    }

    const queue = this.#pendingClientFrames.get(clientId) ?? [];
    if (queue.length >= MAX_PENDING_CLIENT_FRAMES) {
      queue.shift();
    }
    queue.push(frameJson);
    this.#pendingClientFrames.set(clientId, queue);
  }

  private disconnectClient(clientId: string): void {
    const sse = this.#sseClients.get(clientId);
    if (sse) {
      clearInterval(sse.heartbeat);
      sse.signalCleanup?.();
      this.#sseClients.delete(clientId);
      try {
        sse.controller.close();
      } catch {
        // already closed
      }
    }

    const subs = this.#clientSubs.get(clientId);
    if (subs) {
      for (const subId of [...subs]) {
        this.unsubscribeById(subId);
      }
      this.#clientSubs.delete(clientId);
    }

    this.#pendingClientFrames.delete(clientId);
    this.#clientTokens.delete(clientId);
  }

  // ---------------- Server SSE Endpoint ----------------

  handleSseRequest(request: Request): Response {
    this.assertEnabled();

    const url = new URL(request.url, "http://localhost");
    const clientId = url.searchParams.get("clientId") ?? "";
    const token = url.searchParams.get("token") ?? "";
    const expectedToken = clientId ? this.#clientTokens.get(clientId) : undefined;

    if (!clientId || !expectedToken || token !== expectedToken) {
      return new Response(JSON.stringify({ error: "Forbidden" }), {
        status: 403,
        headers: { "Content-Type": "application/json" },
      });
    }

    // Close any prior SSE stream for the same clientId before opening new one
    const existing = this.#sseClients.get(clientId);
    if (existing) {
      clearInterval(existing.heartbeat);
      existing.signalCleanup?.();
      this.#sseClients.delete(clientId);
      try {
        existing.controller.close();
      } catch {
        // ignore
      }
    }

    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      start: (controller) => {
        controller.enqueue(encoder.encode(`: connected ${clientId}\n\n`));

        const pending = this.#pendingClientFrames.get(clientId);
        if (pending && pending.length > 0) {
          this.#pendingClientFrames.delete(clientId);
          for (const frame of pending) {
            controller.enqueue(
              encoder.encode(`event: xansql\ndata: ${frame}\n\n`),
            );
          }
        }

        const heartbeat = setInterval(() => {
          try {
            controller.enqueue(encoder.encode(": ping\n\n"));
          } catch {
            this.disconnectClient(clientId);
          }
        }, SSE_HEARTBEAT_MS);
        heartbeat.unref?.();

        const onAbort = () => {
          this.disconnectClient(clientId);
        };
        request.signal?.addEventListener("abort", onAbort, { once: true });

        this.#sseClients.set(clientId, {
          clientId,
          controller,
          heartbeat,
          signalCleanup: request.signal
            ? () => request.signal.removeEventListener("abort", onAbort)
            : undefined,
        });
      },
      cancel: () => {
        this.disconnectClient(clientId);
      },
    });

    return new Response(stream, {
      status: 200,
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
      },
    });
  }

  // ---------------- Server WebSocket Integration ----------------

  async attachWebSocket(
    target:
      | HttpServer
      | MinimalWebSocketServer
      | { port: number; path?: string },
    options?: { path?: string },
  ): Promise<MinimalWebSocketServer> {
    this.assertEnabled();
    await this.ensureAdapterSubscribed();

    let wss: MinimalWebSocketServer;
    if ("on" in target && !("listen" in target)) {
      wss = target as MinimalWebSocketServer;
    } else {
      const wsPkg = "ws";
      const wsMod = (await import(/* @vite-ignore */ wsPkg)) as {
        WebSocketServer: new (opts: Record<string, unknown>) => MinimalWebSocketServer;
      };
      const wsPath = normalizePath(options?.path ?? this.config.path);
      if ("port" in target && typeof target.port === "number") {
        wss = new wsMod.WebSocketServer({
          port: target.port,
          path: normalizePath(target.path ?? wsPath),
        });
      } else {
        wss = new wsMod.WebSocketServer({
          server: target,
          path: wsPath,
        });
      }
      this.#ownedWsServers.add(wss);
    }

    wss.on(
      "connection",
      (socket: MinimalWebSocket, req?: IncomingMessage) => {
        let boundClientId = "";
        const socketSubs = new Set<string>();

        const tryBindQueryAuth = () => {
          if (!req?.url) return false;
          try {
            const u = new URL(req.url, "http://localhost");
            const cid = u.searchParams.get("clientId") ?? "";
            const tok = u.searchParams.get("token") ?? "";
            if (cid && tok && this.#clientTokens.get(cid) === tok) {
              boundClientId = cid;
              this.bindWsSocket(cid, socket);
              return true;
            }
          } catch {
            // ignore
          }
          return false;
        };

        tryBindQueryAuth();

        socket.on("message", (raw: unknown) => {
          let msg: Record<string, any>;
          try {
            const text =
              typeof raw === "string"
                ? raw
                : Buffer.isBuffer(raw)
                  ? raw.toString("utf8")
                  : String(raw);
            msg = deserializeBridgePayload(JSON.parse(text)) as Record<string, any>;
          } catch {
            return;
          }

          if (msg?.type === "hello") {
            const cid = typeof msg.clientId === "string" ? msg.clientId : "";
            const tok = typeof msg.token === "string" ? msg.token : "";
            if (!cid || !tok || this.#clientTokens.get(cid) !== tok) {
              socket.send(
                JSON.stringify({ type: "error", message: "Forbidden" }),
              );
              socket.close(1008, "Forbidden");
              return;
            }
            boundClientId = cid;
            this.bindWsSocket(cid, socket);
            socket.send(JSON.stringify({ type: "ready", clientId: cid }));
            return;
          }

          if (msg?.type === "subscribe") {
            if (this.#hasAuthGuard() && !boundClientId) {
              socket.send(
                JSON.stringify({
                  type: "error",
                  subscriptionId: msg.subscriptionId,
                  message: "Unauthorized WebSocket subscription. Authorize via HTTP bridge first.",
                }),
              );
              return;
            }

            if (!boundClientId) {
              boundClientId =
                typeof msg.clientId === "string" && msg.clientId
                  ? msg.clientId
                  : randomId();
              this.bindWsSocket(boundClientId, socket);
            }

            try {
              const res = this.registerRemoteSubscription({
                clientId: boundClientId,
                subscriptionId:
                  typeof msg.subscriptionId === "string"
                    ? msg.subscriptionId
                    : undefined,
                modelName: String(msg.model ?? ""),
                action: (msg.queryAction ?? "find") as RealtimeReadAction,
                queryArgs: (msg.queryArgs ?? {}) as Record<string, unknown>,
                id: msg.id as number | string | undefined,
                shardId:
                  msg.shard !== undefined && msg.shard !== null
                    ? String(msg.shard)
                    : null,
                bucket: typeof msg.bucket === "string" ? msg.bucket : undefined,
                transport: "ws",
              });
              socketSubs.add(res.subscriptionId);
              socket.send(
                JSON.stringify({
                  type: "subscribed",
                  subscriptionId: res.subscriptionId,
                  bucket: res.bucket,
                }),
              );
            } catch (err) {
              socket.send(
                JSON.stringify({
                  type: "error",
                  subscriptionId: msg.subscriptionId,
                  message: err instanceof Error ? err.message : String(err),
                }),
              );
            }
            return;
          }

          if (
            msg?.type === "unsubscribe" &&
            typeof msg.subscriptionId === "string"
          ) {
            socketSubs.delete(msg.subscriptionId);
            this.unsubscribeById(msg.subscriptionId);
          }
        });

        socket.on("close", () => {
          if (boundClientId) {
            const set = this.#wsClients.get(boundClientId);
            set?.delete(socket);
            if (set && set.size === 0) {
              this.#wsClients.delete(boundClientId);
              this.disconnectClient(boundClientId);
            }
          }
          for (const subId of socketSubs) {
            this.unsubscribeById(subId);
          }
          socketSubs.clear();
        });
      },
    );

    return wss;
  }

  private bindWsSocket(clientId: string, socket: MinimalWebSocket): void {
    let set = this.#wsClients.get(clientId);
    if (!set) {
      set = new Set();
      this.#wsClients.set(clientId, set);
    }
    set.add(socket);

    const pending = this.#pendingClientFrames.get(clientId);
    if (pending && pending.length > 0 && socket.readyState === 1) {
      this.#pendingClientFrames.delete(clientId);
      for (const frame of pending) {
        socket.send(frame);
      }
    }
  }

  // ---------------- Client Bridge Subscriptions ----------------

  async subscribeClient(
    callRpc: RealtimeBridgeRpcCaller,
    params: {
      modelName: string;
      queryAction: RealtimeReadAction;
      queryArgs: Record<string, unknown>;
      id?: number | string;
      option: XansqlRealtimeQueryOption<any>;
    },
  ): Promise<() => void> {
    this.assertEnabled();

    if (params.option.signal?.aborted) {
      return () => {};
    }

    const subId = randomId();
    const cleanArgs = stripRealtimeOption(params.queryArgs) ?? {};
    const signal = params.option.signal;
    const onAbort = () => {
      this.unsubscribeClientSubscription(subId, callRpc);
    };
    signal?.addEventListener("abort", onAbort, { once: true });

    const entry: ClientSubscriptionEntry = {
      subscriptionId: subId,
      bucket: params.option.bucket,
      model: params.modelName,
      queryAction: params.queryAction,
      id: params.id,
      queryArgs: cleanArgs,
      onUpdate: params.option.onUpdate,
      onError: params.option.onError,
      cleanupSignal: signal
        ? () => signal.removeEventListener("abort", onAbort)
        : undefined,
    };
    this.#clientRegistry.set(subId, entry);

    try {
      const rpcRes = await callRpc<{
        subscriptionId: string;
        bucket: string;
        streamToken: string;
      }>(params.modelName, "subscribe", {
        clientId: this.#clientId,
        subscriptionId: subId,
        queryAction: params.queryAction,
        queryArgs: cleanArgs,
        id: params.id,
        bucket: params.option.bucket,
        transport: this.config.transport,
      });

      this.#streamToken = rpcRes.streamToken;
      entry.bucket = rpcRes.bucket;

      await this.ensureClientTransportConnected();
    } catch (err) {
      this.#clientRegistry.delete(subId);
      entry.cleanupSignal?.();
      throw err;
    }

    return () => {
      this.unsubscribeClientSubscription(subId, callRpc);
    };
  }

  private unsubscribeClientSubscription(
    subId: string,
    callRpc?: RealtimeBridgeRpcCaller,
  ): boolean {
    const entry = this.#clientRegistry.get(subId);
    if (!entry) return false;
    this.#clientRegistry.delete(subId);
    entry.cleanupSignal?.();

    if (this.#clientRegistry.size === 0) {
      this.closeClientTransport();
    } else if (callRpc) {
      void callRpc(entry.model, "unsubscribe", {
        clientId: this.#clientId,
        subscriptionId: subId,
      }).catch(() => {});
    } else if (
      this.#clientWs &&
      "readyState" in this.#clientWs &&
      this.#clientWs.readyState === 1
    ) {
      this.#clientWs.send(
        JSON.stringify({ type: "unsubscribe", subscriptionId: subId }),
      );
    }

    return true;
  }

  private getFullSseUrl(): string {
    const base = (this.#basepathGetter() ?? "").replace(/\/+$/, "");
    const raw = `${base}${this.config.path}`;
    const qs = `clientId=${encodeURIComponent(this.#clientId)}&token=${encodeURIComponent(this.#streamToken ?? "")}`;
    return `${raw}?${qs}`;
  }

  private getFullWsUrl(): string {
    if (this.config.url) {
      const sep = this.config.url.includes("?") ? "&" : "?";
      return `${this.config.url}${sep}clientId=${encodeURIComponent(this.#clientId)}&token=${encodeURIComponent(this.#streamToken ?? "")}`;
    }

    const base = (this.#basepathGetter() ?? "").replace(/\/+$/, "");
    if (/^https?:\/\//i.test(base)) {
      const wsBase = base.replace(/^http/i, "ws");
      return `${wsBase}${this.config.path}?clientId=${encodeURIComponent(this.#clientId)}&token=${encodeURIComponent(this.#streamToken ?? "")}`;
    }

    const loc = (globalThis as { location?: { protocol?: string; host?: string } }).location;
    if (loc?.host) {
      const proto = loc.protocol === "https:" ? "wss:" : "ws:";
      return `${proto}//${loc.host}${base}${this.config.path}?clientId=${encodeURIComponent(this.#clientId)}&token=${encodeURIComponent(this.#streamToken ?? "")}`;
    }

    throw new XansqlError(
      "WebSocket client requires realtime.url or an absolute bridge.basepath when running outside a browser.",
      { code: "CONFIG_ERROR" },
    );
  }

  private async ensureClientTransportConnected(): Promise<void> {
    if (this.#closed || this.#clientRegistry.size === 0) return;

    if (this.config.transport === "ws") {
      await this.ensureClientWsConnected();
    } else {
      this.ensureClientSseConnected();
    }
  }

  private ensureClientSseConnected(): void {
    if (this.#sseLoopPromise || this.#closed || this.#clientRegistry.size === 0) {
      return;
    }

    const runSse = async () => {
      while (!this.#closed && this.#clientRegistry.size > 0) {
        const abort = new AbortController();
        this.#sseAbort = abort;

        try {
          const response = await fetch(this.getFullSseUrl(), {
            method: "GET",
            credentials: "same-origin",
            headers: { Accept: "text/event-stream" },
            signal: abort.signal,
          });

          if (!response.ok || !response.body) {
            throw new Error(
              `Realtime SSE connection failed (${response.status}).`,
            );
          }

          const reader = response.body.getReader();
          const decoder = new TextDecoder();
          let buffer = "";

          for (;;) {
            const { value, done } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });

            let idx: number;
            while ((idx = buffer.indexOf("\n\n")) !== -1) {
              const rawEvent = buffer.slice(0, idx);
              buffer = buffer.slice(idx + 2);
              this.processSseChunk(rawEvent);
            }
          }
        } catch (err) {
          if (abort.signal.aborted || this.#closed || this.#clientRegistry.size === 0) {
            break;
          }
          for (const entry of this.#clientRegistry.values()) {
            entry.onError?.(err);
          }
          await new Promise<void>((resolve) => {
            const t = setTimeout(resolve, 1000);
            t.unref?.();
            this.#clientReconnectTimer = t;
          });
        } finally {
          if (this.#sseAbort === abort) {
            this.#sseAbort = null;
          }
        }
      }
    };

    this.#sseLoopPromise = runSse().finally(() => {
      this.#sseLoopPromise = null;
    });
  }

  private processSseChunk(rawBlock: string): void {
    const lines = rawBlock.split(/\r?\n/);
    const dataLines: string[] = [];
    for (const line of lines) {
      if (!line || line.startsWith(":")) continue;
      if (line.startsWith("data:")) {
        dataLines.push(line.slice(5).trimStart());
      }
    }
    if (dataLines.length === 0) return;
    this.dispatchClientMessage(dataLines.join("\n"));
  }

  private async ensureClientWsConnected(): Promise<void> {
    if (
      this.#clientWs &&
      "readyState" in this.#clientWs &&
      (this.#clientWs.readyState === 0 || this.#clientWs.readyState === 1)
    ) {
      if (this.#clientWsPromise) {
        await this.#clientWsPromise;
      }
      return;
    }

    const wsUrl = this.getFullWsUrl();
    const GlobalWS = (globalThis as { WebSocket?: new (url: string) => WebSocket }).WebSocket;

    this.#clientWsPromise = (async () => {
      let ws: MinimalWebSocket | WebSocket;
      if (typeof GlobalWS === "function") {
        ws = new GlobalWS(wsUrl);
      } else {
        const wsPkg = "ws";
        const wsMod = (await import(/* @vite-ignore */ wsPkg)) as {
          WebSocket: new (url: string) => MinimalWebSocket;
        };
        ws = new wsMod.WebSocket(wsUrl);
      }
      this.#clientWs = ws;

      await new Promise<void>((resolve, reject) => {
        const onOpen = () => {
          resolve();
        };
        const onMessage = (rawOrEvent: unknown) => {
          const payload =
            rawOrEvent &&
            typeof rawOrEvent === "object" &&
            "data" in rawOrEvent
              ? (rawOrEvent as { data: unknown }).data
              : rawOrEvent;
          const text =
            typeof payload === "string"
              ? payload
              : Buffer.isBuffer(payload)
                ? payload.toString("utf8")
                : String(payload);
          this.dispatchClientMessage(text);
        };
        const onError = (err: unknown) => {
          reject(err instanceof Error ? err : new Error("WebSocket error"));
          for (const entry of this.#clientRegistry.values()) {
            entry.onError?.(err);
          }
        };
        const onClose = () => {
          if (this.#clientWs === ws) {
            this.#clientWs = null;
          }
        };

        if ("addEventListener" in ws && typeof ws.addEventListener === "function") {
          ws.addEventListener("open", onOpen, { once: true });
          ws.addEventListener("message", onMessage);
          ws.addEventListener("error", onError);
          ws.addEventListener("close", onClose);
        } else {
          const mws = ws as MinimalWebSocket;
          mws.on("open", onOpen);
          mws.on("message", onMessage);
          mws.on("error", onError);
          mws.on("close", onClose);
        }
      });
    })();

    try {
      await this.#clientWsPromise;
    } finally {
      this.#clientWsPromise = null;
    }
  }

  private dispatchClientMessage(rawJson: string): void {
    let parsed: Record<string, any>;
    try {
      parsed = deserializeBridgePayload(JSON.parse(rawJson)) as Record<string, any>;
    } catch {
      return;
    }

    const subId =
      typeof parsed?.subscriptionId === "string" ? parsed.subscriptionId : "";
    if (!subId) return;

    const entry = this.#clientRegistry.get(subId);
    if (!entry) return;

    if (parsed.type === "update") {
      try {
        entry.onUpdate(parsed.data, parsed.event as XansqlRealtimeEvent);
      } catch (err) {
        entry.onError?.(err);
      }
    } else if (parsed.type === "error") {
      entry.onError?.(new Error(String(parsed.message ?? "Realtime error")));
    }
  }

  private closeClientTransport(): void {
    if (this.#clientReconnectTimer !== null) {
      clearTimeout(this.#clientReconnectTimer);
      this.#clientReconnectTimer = null;
    }
    if (this.#sseAbort) {
      this.#sseAbort.abort();
      this.#sseAbort = null;
    }
    if (this.#clientWs) {
      try {
        this.#clientWs.close();
      } catch {
        // ignore
      }
      this.#clientWs = null;
    }
  }

  async close(): Promise<void> {
    this.#closed = true;
    this.closeClientTransport();

    for (const entry of this.#clientRegistry.values()) {
      entry.cleanupSignal?.();
    }
    this.#clientRegistry.clear();

    for (const bucket of this.#buckets.values()) {
      if (bucket.pendingTimer !== null) {
        clearTimeout(bucket.pendingTimer);
        bucket.pendingTimer = null;
      }
      for (const sub of bucket.subscribers.values()) {
        if (sub.kind === "local") sub.cleanupSignal?.();
      }
    }
    this.#buckets.clear();
    this.#subToBucket.clear();

    for (const clientId of [...this.#sseClients.keys()]) {
      this.disconnectClient(clientId);
    }

    for (const sockets of this.#wsClients.values()) {
      for (const ws of sockets) {
        try {
          ws.close();
        } catch {
          // ignore
        }
      }
    }
    this.#wsClients.clear();
    this.#clientSubs.clear();
    this.#clientTokens.clear();
    this.#pendingClientFrames.clear();

    if (this.#adapterUnsubscribe) {
      try {
        await this.#adapterUnsubscribe();
      } catch {
        // ignore
      }
      this.#adapterUnsubscribe = null;
    }

    await Promise.all(
      [...this.#ownedWsServers].map(
        (wss) =>
          new Promise<void>((resolve) => {
            try {
              wss.close(() => resolve());
            } catch {
              resolve();
            }
          }),
      ),
    );
    this.#ownedWsServers.clear();
  }
}
