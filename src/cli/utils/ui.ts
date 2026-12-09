import chalk from "chalk";
import ora from "ora";
import pc from "picocolors";

export { chalk, pc };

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
    spinner.fail(chalk.red(text));
    throw error;
  }
}
