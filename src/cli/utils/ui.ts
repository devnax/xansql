import ora from "ora";
import pcImport from "picocolors";

const pcMod =
  typeof (pcImport as { createColors?: unknown }).createColors === "function"
    ? pcImport
    : ((pcImport as unknown as { default?: typeof pcImport }).default ?? pcImport);

// picocolors enables ANSI output on Windows even when stdout is piped; match TTY behavior unless forced.
const colorEnabled =
  !(Boolean(process.env.NO_COLOR) || process.argv.includes("--no-color")) &&
  (Boolean(process.env.FORCE_COLOR) ||
    process.argv.includes("--color") ||
    (Boolean(process.stdout?.isTTY) && process.env.TERM !== "dumb"));

const pc = pcMod.createColors(colorEnabled);

export { pc };

export function formatDbTag(name: string): string {
  return pc.cyan(`[${name}]`);
}

export async function withSpinner<T>(
  text: string,
  task: () => Promise<T>,
  successText?: string | ((result: T) => string),
): Promise<T> {
  const spinner = ora({ text, color: "cyan" }).start();
  try {
    const result = await task();
    if (successText) {
      const msg =
        typeof successText === "function" ? successText(result) : successText;
      spinner.succeed(msg);
    } else {
      spinner.stop();
    }
    return result;
  } catch (error) {
    spinner.fail(pc.red(text));
    throw error;
  }
}
