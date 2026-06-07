// @bun
// src/activity.ts
var FILE_ARG_KEYS = ["path", "file", "filePath", "file_path", "target_file"];
function asRecord(value) {
  return typeof value === "object" && value !== null ? value : undefined;
}
function basenameFromPath(value) {
  if (typeof value !== "string")
    return;
  const trimmed = value.trim();
  if (!trimmed)
    return;
  const normalized = trimmed.replace(/\\/g, "/").replace(/\/+$/g, "");
  const index = normalized.lastIndexOf("/");
  return index >= 0 ? normalized.slice(index + 1) : normalized;
}
function fileFromArgs(args) {
  const record = asRecord(args);
  if (!record)
    return;
  for (const key of FILE_ARG_KEYS) {
    const file = basenameFromPath(record[key]);
    if (file)
      return file;
  }
  const input = asRecord(record.input);
  if (!input)
    return;
  for (const key of FILE_ARG_KEYS) {
    const file = basenameFromPath(input[key]);
    if (file)
      return file;
  }
  return;
}
function commandActivity(args) {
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
function idleActivity() {
  return { state: "idle", text: "Idle" };
}
function thinkingActivity(text = "Thinking") {
  return { state: "thinking", text };
}
function activityForTool(toolName, args) {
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

// src/discord.ts
import { Client } from "@xhayper/discord-rpc";
var CONNECT_TIMEOUT_MS = 1e4;
function errorFromUnknown(error) {
  return error instanceof Error ? error : new Error(String(error));
}
function withTimeout(promise, ms, label) {
  const deferred = Promise.withResolvers();
  const timer = setTimeout(() => deferred.reject(new Error(`${label} timed out`)), ms);
  promise.then((value) => {
    clearTimeout(timer);
    deferred.resolve(value);
  }, (error) => {
    clearTimeout(timer);
    deferred.reject(errorFromUnknown(error));
  });
  return deferred.promise;
}
function toSetActivity(payload) {
  return {
    name: payload.name,
    details: payload.details,
    state: payload.state,
    largeImageKey: payload.largeImageKey,
    largeImageText: payload.largeImageText,
    smallImageKey: payload.smallImageKey,
    smallImageText: payload.smallImageText,
    startTimestamp: payload.startTimestamp,
    buttons: payload.buttons,
    statusDisplayType: payload.statusDisplayType
  };
}

class DiscordPresence {
  clientId;
  #client;
  #connected = false;
  #connecting = false;
  constructor(clientId) {
    this.clientId = clientId;
  }
  get isConnected() {
    return this.#connected;
  }
  async#destroyClient() {
    try {
      await this.#client?.destroy();
    } finally {
      this.#client = undefined;
      this.#connected = false;
    }
  }
  async#ensureClient() {
    if (this.#connected && this.#client)
      return true;
    if (this.#connecting || this.clientId.length === 0)
      return false;
    this.#connecting = true;
    await this.#destroyClient();
    try {
      const client = new Client({ clientId: this.clientId, transport: { type: "ipc" } });
      client.on("disconnected", () => {
        this.#connected = false;
      });
      try {
        await withTimeout(client.connect(), CONNECT_TIMEOUT_MS, "discord connect");
      } catch (error) {
        await client.destroy().catch(() => {
          return;
        });
        throw errorFromUnknown(error);
      }
      const transport = client.transport;
      transport.socket?.on("error", () => {
        this.#connected = false;
      });
      this.#client = client;
      this.#connected = true;
      return true;
    } catch {
      this.#connected = false;
      return false;
    } finally {
      this.#connecting = false;
    }
  }
  async setActivity(payload) {
    if (Object.keys(payload).length === 0) {
      await this.clearActivity();
      return;
    }
    if (!await this.#ensureClient())
      return;
    try {
      await this.#client?.user?.setActivity(toSetActivity(payload));
    } catch {
      this.#connected = false;
    }
  }
  async clearActivity() {
    if (!this.#connected || !this.#client)
      return;
    try {
      await this.#client.user?.clearActivity();
    } catch {
      this.#connected = false;
    }
  }
  async destroy() {
    await this.#destroyClient();
  }
}

// src/presence.ts
var DEFAULT_CLIENT_ID = "1513103116684361829";
var OH_MY_PI_URL = "https://github.com/can1357/oh-my-pi";
function resolveClientId(env = process.env) {
  return env.OMP_DISCORD_CLIENT_ID || env.VDP_DISCORD_CLIENT_ID || DEFAULT_CLIENT_ID;
}
function resolveBranding(env = process.env) {
  const clientId = resolveClientId(env);
  return {
    clientId,
    useApplicationAssets: clientId !== DEFAULT_CLIENT_ID
  };
}
function projectNameFromCwd(cwd) {
  const normalized = cwd.trim().replace(/\\/g, "/").replace(/\/+$/g, "");
  if (!normalized)
    return "workspace";
  const index = normalized.lastIndexOf("/");
  return index >= 0 ? normalized.slice(index + 1) || "workspace" : normalized;
}
function modelLabel(model) {
  if (typeof model !== "object" || model === null)
    return;
  const record = model;
  const id = record.id;
  if (typeof id === "string" && id.length > 0)
    return id;
  const name = record.name;
  return typeof name === "string" && name.length > 0 ? name : undefined;
}
function titleCase(value) {
  if (value.length === 0)
    return value;
  return `${value[0]?.toUpperCase() ?? ""}${value.slice(1)}`;
}
function renderPresence(context) {
  const project = projectNameFromCwd(context.cwd);
  const model = modelLabel(context.model);
  const stateParts = [project];
  if (model)
    stateParts.push(model);
  if (typeof context.contextPercent === "number" && Number.isFinite(context.contextPercent)) {
    stateParts.push(`${Math.round(context.contextPercent)}% context`);
  }
  const payload = {
    name: "Oh My Pi",
    details: context.activity.text === "Idle" ? "Oh My Pi is ready" : context.activity.text,
    state: stateParts.join(" \xB7 "),
    startTimestamp: context.startedAt,
    buttons: [{ label: "Oh My Pi", url: OH_MY_PI_URL }],
    statusDisplayType: 2
  };
  if (context.useApplicationAssets) {
    payload.largeImageKey = "logo";
    payload.largeImageText = "Oh My Pi";
    payload.smallImageKey = `status-${context.activity.state}`;
    payload.smallImageText = titleCase(context.activity.state);
  }
  return payload;
}

// src/index.ts
var client;
var enabled = process.env.OMP_DISCORD_PRESENCE !== "0" && process.env.OMP_DISCORD_PRESENCE !== "false";
var startedAt = Date.now();
var currentActivity = idleActivity();
var activeToolCount = 0;
var branding = resolveBranding();
function errorMessage(error) {
  return error instanceof Error ? error.message : String(error);
}
function discord() {
  client ??= new DiscordPresence(branding.clientId);
  return client;
}
function publish(pi, ctx, activity) {
  currentActivity = activity;
  if (!enabled)
    return;
  const usage = ctx.getContextUsage();
  const payload = renderPresence({
    cwd: ctx.cwd,
    model: ctx.model,
    contextPercent: usage?.percent,
    startedAt,
    activity,
    useApplicationAssets: branding.useApplicationAssets
  });
  discord().setActivity(payload).catch((error) => {
    pi.logger.warn("Discord presence update failed", { error: errorMessage(error) });
  });
}
async function shutdown(pi) {
  try {
    const presence = discord();
    await presence.clearActivity();
    await presence.destroy();
  } catch (error) {
    pi.logger.warn("Discord presence shutdown failed", { error: errorMessage(error) });
  }
}
function ohMyPiDiscordPresence(pi) {
  pi.on("session_start", (_event, ctx) => {
    startedAt = Date.now();
    activeToolCount = 0;
    publish(pi, ctx, idleActivity());
  });
  pi.on("input", (event, ctx) => {
    if (event.text.trim().length === 0)
      return;
    publish(pi, ctx, thinkingActivity("Reading your prompt"));
  });
  pi.on("before_agent_start", (_event, ctx) => {
    publish(pi, ctx, thinkingActivity());
  });
  pi.on("agent_start", (_event, ctx) => {
    publish(pi, ctx, thinkingActivity());
  });
  pi.on("tool_execution_start", (event, ctx) => {
    activeToolCount += 1;
    publish(pi, ctx, activityForTool(event.toolName, event.args));
  });
  pi.on("tool_execution_end", (event, ctx) => {
    activeToolCount = Math.max(0, activeToolCount - 1);
    if (event.isError) {
      publish(pi, ctx, { state: "running", text: `Recovering from ${event.toolName}` });
      return;
    }
    if (activeToolCount === 0)
      publish(pi, ctx, thinkingActivity());
  });
  pi.on("auto_compaction_start", (_event, ctx) => {
    publish(pi, ctx, thinkingActivity("Compacting context"));
  });
  pi.on("auto_retry_start", (_event, ctx) => {
    publish(pi, ctx, { state: "waiting", text: "Retrying after an error" });
  });
  pi.on("todo_reminder", (_event, ctx) => {
    publish(pi, ctx, { state: "running", text: "Planning next steps" });
  });
  pi.on("agent_end", (_event, ctx) => {
    activeToolCount = 0;
    publish(pi, ctx, idleActivity());
  });
  pi.on("turn_end", (_event, ctx) => {
    activeToolCount = 0;
    publish(pi, ctx, idleActivity());
  });
  pi.on("session_shutdown", async () => {
    await shutdown(pi);
  });
  pi.registerCommand("discord-presence", {
    description: "Show or change this session's Discord Rich Presence state",
    handler: async (args, ctx) => {
      const action = args.trim().toLowerCase();
      if (action === "off" || action === "disable") {
        enabled = false;
        await discord().clearActivity();
        ctx.ui.notify("Discord presence disabled for this Oh My Pi session.", "info");
        return;
      }
      if (action === "on" || action === "enable") {
        enabled = true;
        publish(pi, ctx, currentActivity);
        ctx.ui.notify("Discord presence enabled for this Oh My Pi session.", "info");
        return;
      }
      const state = enabled ? "enabled" : "disabled";
      const connection = discord().isConnected ? "connected" : "not connected";
      ctx.ui.notify(`Discord presence is ${state}; Discord is ${connection}.`, "info");
    }
  });
}
export {
  ohMyPiDiscordPresence as default
};
