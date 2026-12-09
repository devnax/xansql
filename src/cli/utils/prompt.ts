import { cancel, isCancel, select } from "@clack/prompts";

export async function promptSelect(
  title: string,
  options: { label: string; value: string }[],
): Promise<string> {
  if (options.length === 0) {
    throw new Error("No options available to select.");
  }

  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    throw new Error("Interactive selection requires a TTY.");
  }

  const choice = await select({
    message: title,
    options,
  });

  if (isCancel(choice)) {
    cancel("Selection cancelled.");
    throw new Error("Selection cancelled.");
  }

  return choice;
}
