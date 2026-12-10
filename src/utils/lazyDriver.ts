export type LazyDriverGetter<T> = (() => Promise<T>) & {
  reset: () => void;
};

function unwrapDriverModule(mod: any): any {
  let current = mod;
  while (
    current &&
    typeof current === "object" &&
    "default" in current &&
    current.default !== undefined &&
    current.default !== current
  ) {
    current = current.default;
  }
  return current;
}

export function createLazyDriver<T>(
  dialectName: string,
  pkg: string,
  init: (mod: any) => T | Promise<T>,
): LazyDriverGetter<T> {
  let instancePromise: Promise<T> | null = null;

  const get = (() => {
    if (typeof window !== "undefined") {
      return Promise.reject(
        new Error(`${dialectName} can only execute in a server environment.`),
      );
    }

    if (!instancePromise) {
      instancePromise = import(/* @vite-ignore */ pkg)
        .then((mod) => init(unwrapDriverModule(mod)))
        .catch((err) => {
          instancePromise = null;
          throw err;
        });
    }

    return instancePromise;
  }) as LazyDriverGetter<T>;

  get.reset = () => {
    instancePromise = null;
  };

  return get;
}
