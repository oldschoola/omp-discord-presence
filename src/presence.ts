import type { Activity } from "./activity";

export const DEFAULT_CLIENT_ID = "1513103116684361829";
export const OH_MY_PI_URL = "https://github.com/can1357/oh-my-pi";

export interface PresenceButton {
  label: string;
  url: string;
}

export interface PresencePayload {
  name?: string;
  details?: string;
  state?: string;
  largeImageKey?: string;
  largeImageText?: string;
  smallImageKey?: string;
  smallImageText?: string;
  startTimestamp?: number;
  buttons?: PresenceButton[];
  statusDisplayType?: number;
}

export interface PresenceContext {
  cwd: string;
  model: unknown;
  contextPercent: number | null | undefined;
  startedAt: number;
  activity: Activity;
  useApplicationAssets: boolean;
}

export function resolveClientId(env: Record<string, string | undefined> = process.env): string {
  return env.OMP_DISCORD_CLIENT_ID || env.VDP_DISCORD_CLIENT_ID || DEFAULT_CLIENT_ID;
}

export interface PresenceBranding {
  clientId: string;
  useApplicationAssets: boolean;
}

export function resolveBranding(env: Record<string, string | undefined> = process.env): PresenceBranding {
  const clientId = resolveClientId(env);
  return {
    clientId,
    useApplicationAssets: clientId !== DEFAULT_CLIENT_ID,
  };
}

export function projectNameFromCwd(cwd: string): string {
  const normalized = cwd.trim().replace(/\\/g, "/").replace(/\/+$/g, "");
  if (!normalized) return "workspace";
  const index = normalized.lastIndexOf("/");
  return index >= 0 ? normalized.slice(index + 1) || "workspace" : normalized;
}

export function modelLabel(model: unknown): string | undefined {
  if (typeof model !== "object" || model === null) return undefined;
  const record = model as Record<string, unknown>;
  const id = record.id;
  if (typeof id === "string" && id.length > 0) return id;
  const name = record.name;
  return typeof name === "string" && name.length > 0 ? name : undefined;
}

function titleCase(value: string): string {
  if (value.length === 0) return value;
  return `${value[0]?.toUpperCase() ?? ""}${value.slice(1)}`;
}

export function renderPresence(context: PresenceContext): PresencePayload {
  const project = projectNameFromCwd(context.cwd);
  const model = modelLabel(context.model);
  const stateParts = [project];
  if (model) stateParts.push(model);
  if (typeof context.contextPercent === "number" && Number.isFinite(context.contextPercent)) {
    stateParts.push(`${Math.round(context.contextPercent)}% context`);
  }

  const payload: PresencePayload = {
    name: "Oh My Pi",
    details: context.activity.text === "Idle" ? "Oh My Pi is ready" : context.activity.text,
    state: stateParts.join(" · "),
    startTimestamp: context.startedAt,
    buttons: [{ label: "Oh My Pi", url: OH_MY_PI_URL }],
    statusDisplayType: 2,
  };

  if (context.useApplicationAssets) {
    payload.largeImageKey = "logo";
    payload.largeImageText = "Oh My Pi";
    payload.smallImageKey = `status-${context.activity.state}`;
    payload.smallImageText = titleCase(context.activity.state);
  }

  return payload;
}
