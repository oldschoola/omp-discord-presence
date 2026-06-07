export interface ContextUsage {
  percent: number | null;
}

export interface ExtensionContext {
  cwd: string;
  model: unknown;
  getContextUsage(): ContextUsage | undefined;
}

export interface ExtensionCommandContext extends ExtensionContext {
  ui: {
    notify(message: string, type?: "info" | "warning" | "error" | "success"): void;
  };
}

export interface Logger {
  warn(message: string, details?: Record<string, unknown>): void;
}

interface TextInputEvent {
  text: string;
}

interface ToolExecutionStartEvent {
  toolName: string;
  args: unknown;
}

interface ToolExecutionEndEvent {
  toolName: string;
  isError: boolean;
}

type ExtensionHandler<TEvent> = (event: TEvent, ctx: ExtensionContext) => void | Promise<void>;

export interface ExtensionAPI {
  logger: Logger;
  on(event: "session_start", handler: ExtensionHandler<Record<string, never>>): void;
  on(event: "input", handler: ExtensionHandler<TextInputEvent>): void;
  on(event: "before_agent_start", handler: ExtensionHandler<Record<string, never>>): void;
  on(event: "agent_start", handler: ExtensionHandler<Record<string, never>>): void;
  on(event: "tool_execution_start", handler: ExtensionHandler<ToolExecutionStartEvent>): void;
  on(event: "tool_execution_end", handler: ExtensionHandler<ToolExecutionEndEvent>): void;
  on(event: "auto_compaction_start", handler: ExtensionHandler<Record<string, never>>): void;
  on(event: "auto_retry_start", handler: ExtensionHandler<Record<string, never>>): void;
  on(event: "todo_reminder", handler: ExtensionHandler<Record<string, never>>): void;
  on(event: "agent_end", handler: ExtensionHandler<Record<string, never>>): void;
  on(event: "turn_end", handler: ExtensionHandler<Record<string, never>>): void;
  on(event: "session_shutdown", handler: (event: Record<string, never>, ctx: ExtensionContext) => void | Promise<void>): void;
  registerCommand(
    name: string,
    command: {
      description: string;
      handler(args: string, ctx: ExtensionCommandContext): void | Promise<void>;
    },
  ): void;
}
