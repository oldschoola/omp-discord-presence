import type { ExtensionAPI, ExtensionContext } from "./omp-types";
import { activityForTool, idleActivity, thinkingActivity, type Activity } from "./activity";
import { DiscordPresence } from "./discord";
import { renderPresence, resolveBranding } from "./presence";

let client: DiscordPresence | undefined;
let enabled = process.env.OMP_DISCORD_PRESENCE !== "0" && process.env.OMP_DISCORD_PRESENCE !== "false";
let startedAt = Date.now();
let currentActivity = idleActivity();
let activeToolCount = 0;
const branding = resolveBranding();

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function discord(): DiscordPresence {
  client ??= new DiscordPresence(branding.clientId);
  return client;
}

function publish(pi: ExtensionAPI, ctx: ExtensionContext, activity: Activity): void {
  currentActivity = activity;
  if (!enabled) return;

  const usage = ctx.getContextUsage();
  const payload = renderPresence({
    cwd: ctx.cwd,
    model: ctx.model,
    contextPercent: usage?.percent,
    startedAt,
    activity,
    useApplicationAssets: branding.useApplicationAssets,
  });

  void discord().setActivity(payload).catch(error => {
    pi.logger.warn("Discord presence update failed", { error: errorMessage(error) });
  });
}

async function shutdown(pi: ExtensionAPI): Promise<void> {
  try {
    const presence = discord();
    await presence.clearActivity();
    await presence.destroy();
  } catch (error) {
    pi.logger.warn("Discord presence shutdown failed", { error: errorMessage(error) });
  }
}

export default function ohMyPiDiscordPresence(pi: ExtensionAPI): void {
  pi.on("session_start", (_event, ctx) => {
    startedAt = Date.now();
    activeToolCount = 0;
    publish(pi, ctx, idleActivity());
  });

  pi.on("input", (event, ctx) => {
    if (event.text.trim().length === 0) return;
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
    if (activeToolCount === 0) publish(pi, ctx, thinkingActivity());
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
    },
  });
}
