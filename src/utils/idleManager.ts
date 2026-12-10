import type { Dialect } from "../dialect/types.js";

type DialectIdleState = {
  activeOps: number;
  timer: ReturnType<typeof setTimeout> | null;
  closing: Promise<void> | null;
};

/**
 * Tracks per-dialect activity and automatically closes idle connections
 * after `timeoutMs` milliseconds of inactivity. Dialects transparently
 * reconnect on their next operation via their lazy driver.
 */
export class XansqlIdleManager {
  readonly #timeoutMs: number;
  readonly #states = new Map<Dialect, DialectIdleState>();

  constructor(timeoutMs?: number) {
    this.#timeoutMs =
      typeof timeoutMs === "number" &&
      Number.isFinite(timeoutMs) &&
      timeoutMs > 0
        ? Math.floor(timeoutMs)
        : 0;
  }

  get isEnabled(): boolean {
    return this.#timeoutMs > 0;
  }

  private isEligible(dialect: Dialect): boolean {
    if (typeof dialect.close !== "function") return false;
    if (dialect.engine === "sqlite" && dialect.filePath === ":memory:") {
      return false;
    }
    return true;
  }

  private getOrCreateState(dialect: Dialect): DialectIdleState {
    let state = this.#states.get(dialect);
    if (!state) {
      state = { activeOps: 0, timer: null, closing: null };
      this.#states.set(dialect, state);
    }
    return state;
  }

  private clearTimer(state: DialectIdleState): void {
    if (state.timer !== null) {
      clearTimeout(state.timer);
      state.timer = null;
    }
  }

  private schedule(dialect: Dialect, state: DialectIdleState): void {
    if (!this.isEnabled || !this.isEligible(dialect)) return;
    if (state.activeOps > 0 || state.closing) return;

    this.clearTimer(state);
    const timer = setTimeout(() => {
      if (state.timer !== timer) return;
      state.timer = null;
      if (state.activeOps > 0 || state.closing) return;
      void this.closeDialect(dialect).catch(() => {
        // Ignore background idle close errors so timer callbacks cannot crash
      });
    }, this.#timeoutMs);
    timer.unref?.();
    state.timer = timer;
  }

  async runWithDialect<T>(dialect: Dialect, fn: () => Promise<T>): Promise<T> {
    if (!this.isEligible(dialect)) {
      return fn();
    }

    const existing = this.#states.get(dialect);
    if (!this.isEnabled && !existing?.closing) {
      return fn();
    }

    for (;;) {
      const current = this.#states.get(dialect);
      if (!current?.closing) break;
      await current.closing;
    }

    const state = this.getOrCreateState(dialect);
    this.clearTimer(state);
    state.activeOps++;
    try {
      return await fn();
    } finally {
      state.activeOps--;
      if (state.activeOps === 0) {
        if (this.isEnabled) {
          this.schedule(dialect, state);
        } else if (!state.closing && state.timer === null) {
          this.#states.delete(dialect);
        }
      }
    }
  }

  async closeDialect(dialect: Dialect): Promise<void> {
    const existing = this.#states.get(dialect);
    if (existing) {
      this.clearTimer(existing);
      if (existing.closing) {
        await existing.closing;
        return;
      }
    }

    if (typeof dialect.close !== "function") return;

    const targetState = existing ?? this.getOrCreateState(dialect);
    const rawClose = Promise.resolve().then(() => dialect.close?.());
    const settled = rawClose
      .catch(() => {
        // Callers awaiting closeDialect receive rawClose rejection;
        // queued runWithDialect waiters only wait for close completion.
      })
      .finally(() => {
        if (targetState.closing === settled) {
          targetState.closing = null;
        }
        if (targetState.activeOps === 0 && targetState.timer === null) {
          this.#states.delete(dialect);
        }
      });
    targetState.closing = settled;
    await rawClose;
  }

  async closeAll(knownDialects: Iterable<Dialect>): Promise<void> {
    const targets = new Set<Dialect>(knownDialects);
    for (const tracked of this.#states.keys()) {
      targets.add(tracked);
    }

    for (const state of this.#states.values()) {
      this.clearTimer(state);
    }

    await Promise.all([...targets].map((dialect) => this.closeDialect(dialect)));
  }
}
