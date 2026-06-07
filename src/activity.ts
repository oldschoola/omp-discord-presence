export type ActivityState =
  | "idle"
  | "thinking"
  | "editing"
  | "running"
  | "searching"
  | "browsing"
  | "delegating"
  | "waiting";

export interface Activity {
  state: ActivityState;
  text: string;
  file?: string;
}

const FILE_ARG_KEYS = ["path", "file", "filePath", "file_path", "target_file"] as const;

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : undefined;
}

export function basenameFromPath(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  const normalized = trimmed.replace(/\\/g, "/").replace(/\/+$/g, "");
  const index = normalized.lastIndexOf("/");
  return index >= 0 ? normalized.slice(index + 1) : normalized;
}

function fileFromArgs(args: unknown): string | undefined {
  const record = asRecord(args);
  if (!record) return undefined;

  for (const key of FILE_ARG_KEYS) {
    const file = basenameFromPath(record[key]);
    if (file) return file;
  }

  const input = asRecord(record.input);
  if (!input) return undefined;
  for (const key of FILE_ARG_KEYS) {
    const file = basenameFromPath(input[key]);
    if (file) return file;
  }

  return undefined;
}

function commandActivity(args: unknown): Activity {
  const command = asRecord(args)?.command;
  const text = typeof command === "string" ? command.toLowerCase() : "";

  if (/\b(test|vitest|jest|bun test|npm test|cargo test|pytest)\b/.test(text)) {
    return { state: "running", text: "Running tests" };
  }
  if (/\b(check|lint|biome|eslint)\b/.test(text)) {
    return { state: "running", text: "Checking code" };
  }
  if (/\bgit\b/.test(text)) {
    return { state: "running", text: "Working with Git" };
  }

  return { state: "running", text: "Running a command" };
}

export function idleActivity(): Activity {
  return { state: "idle", text: "Idle" };
}

export function thinkingActivity(text = "Thinking"): Activity {
  return { state: "thinking", text };
}

export function activityForTool(toolName: string, args: unknown): Activity {
  const normalized = toolName.toLowerCase();
  const file = fileFromArgs(args);

  switch (normalized) {
    case "edit":
    case "write":
    case "ast_edit":
      return { state: "editing", text: file ? `Editing ${file}` : "Editing files", file };
    case "read":
      return { state: "searching", text: file ? `Reading ${file}` : "Reading files", file };
    case "search":
    case "find":
    case "ast_grep":
    case "lsp":
      return { state: "searching", text: "Searching the codebase" };
    case "bash":
      return commandActivity(args);
    case "eval":
    case "debug":
      return { state: "running", text: "Running code" };
    case "browser":
    case "web_search":
    case "read_url":
      return { state: "browsing", text: "Browsing the web" };
    case "task":
      return { state: "delegating", text: "Running subagents" };
    case "ask":
      return { state: "waiting", text: "Waiting for input" };
    case "github":
      return { state: "running", text: "Working with GitHub" };
    case "todo":
      return { state: "running", text: "Updating tasks" };
    default:
      return { state: "running", text: `Using ${toolName}` };
  }
}
