import {
  cancel,
  confirm,
  intro,
  isCancel,
  multiselect,
  password,
  select,
  text,
} from "@clack/prompts";

function ensureTty(): void {
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    throw new Error("Interactive prompt requires a TTY.");
  }
}

function handleCancel<T>(value: T): Exclude<T, symbol> {
  if (isCancel(value)) {
    cancel("Operation cancelled.");
    throw new Error("Operation cancelled.");
  }
  return value as Exclude<T, symbol>;
}

export function promptIntro(title: string): void {
  intro(title);
}

export async function promptSelect<T extends string = string>(
  title: string,
  options: { label: string; value: T; hint?: string }[],
  initialValue?: T,
): Promise<T> {
  if (options.length === 0) {
    throw new Error("No options available to select.");
  }
  ensureTty();
  const choice = await select({
    message: title,
    options: options as any,
    initialValue,
  });
  return handleCancel(choice) as T;
}

export async function promptText(
  message: string,
  options: {
    placeholder?: string;
    defaultValue?: string;
    initialValue?: string;
    validate?: (value: string) => string | Error | undefined;
  } = {},
): Promise<string> {
  ensureTty();
  const value = await text({
    message,
    placeholder: options.placeholder,
    defaultValue: options.defaultValue,
    initialValue: options.initialValue,
    validate: options.validate
      ? (val) => options.validate!(val ?? "")
      : undefined,
  });
  return handleCancel(value);
}

export async function promptPassword(
  message: string,
  options: {
    validate?: (value: string) => string | Error | undefined;
  } = {},
): Promise<string> {
  ensureTty();
  const value = await password({
    message,
    validate: options.validate
      ? (val) => options.validate!(val ?? "")
      : undefined,
  });
  return handleCancel(value) ?? "";
}

export async function promptConfirm(
  message: string,
  initialValue = false,
): Promise<boolean> {
  ensureTty();
  const value = await confirm({
    message,
    initialValue,
  });
  return handleCancel(value);
}

export async function promptMultiselect<T extends string = string>(
  title: string,
  options: { label: string; value: T; hint?: string }[],
  initialValues?: T[],
): Promise<T[]> {
  if (options.length === 0) {
    return [];
  }
  ensureTty();
  const choices = await multiselect({
    message: title,
    options: options as any,
    initialValues,
    required: false,
  });
  return handleCancel(choices) as T[];
}
