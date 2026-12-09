export function createLazyDriver<T>(
  dialectName: string,
  pkg: string,
  init: (mod: any) => T | Promise<T>,
): () => Promise<T> {
  let instancePromise: Promise<T> | null = null;

  return () => {
    if (typeof window !== "undefined") {
      return Promise.reject(
        new Error(`${dialectName} can only execute in a server environment.`),
      );
    }

    if (!instancePromise) {
      instancePromise = import(/* @vite-ignore */ pkg)
        .then((mod) => init(mod.default ?? mod))
        .catch((err) => {
          instancePromise = null;
          throw err;
        });
    }

    return instancePromise;
  };
}
