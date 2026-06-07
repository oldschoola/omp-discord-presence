import { describe, expect, test } from "bun:test";
import { activityForTool, basenameFromPath } from "../src/activity";
import { DEFAULT_CLIENT_ID, projectNameFromCwd, renderPresence, resolveBranding, resolveClientId } from "../src/presence";

describe("activity mapping", () => {
  test("maps file-editing tools to an editing status with a basename", () => {
    expect(activityForTool("edit", { path: "C:/tmp/oh-my-pi/packages/coding-agent/src/index.ts" })).toEqual({
      state: "editing",
      text: "Editing index.ts",
      file: "index.ts",
    });
  });

  test("maps task delegation and test commands to externally visible statuses", () => {
    expect(activityForTool("task", {})).toEqual({ state: "delegating", text: "Running subagents" });
    expect(activityForTool("bash", { command: "bun test test/presence.test.ts" })).toEqual({
      state: "running",
      text: "Running tests",
    });
  });

  test("normalizes Windows and POSIX paths", () => {
    expect(basenameFromPath("C:\\tmp\\project\\file.ts")).toBe("file.ts");
    expect(basenameFromPath("/tmp/project/file.ts")).toBe("file.ts");
  });
});

describe("presence rendering", () => {
  test("renders Oh My Pi status lines without leaking full paths", () => {
    const payload = renderPresence({
      cwd: "C:/tmp/oh-my-pi",
      model: { id: "openai/gpt-5.1-codex" },
      contextPercent: 42.4,
      startedAt: 123_000,
      activity: { state: "thinking", text: "Thinking" },
      useApplicationAssets: false,
    });

    expect(payload.name).toBe("Oh My Pi");
    expect(payload.details).toBe("Thinking");
    expect(payload.state).toBe("oh-my-pi · openai/gpt-5.1-codex · 42% context");
    expect(payload.largeImageKey).toBeUndefined();
    expect(payload.smallImageKey).toBeUndefined();
    expect(payload.startTimestamp).toBe(123_000);
  });

  test("uses application asset keys only for a custom Discord app id", () => {
    const payload = renderPresence({
      cwd: "C:/tmp/oh-my-pi",
      model: undefined,
      contextPercent: null,
      startedAt: 123_000,
      activity: { state: "thinking", text: "Thinking" },
      useApplicationAssets: true,
    });

    expect(payload.largeImageKey).toBe("logo");
    expect(payload.largeImageText).toBe("Oh My Pi");
    expect(payload.smallImageKey).toBe("status-thinking");
  });

  test("uses environment client id overrides before the bundled default", () => {
    expect(resolveClientId({ OMP_DISCORD_CLIENT_ID: "custom", VDP_DISCORD_CLIENT_ID: "legacy" })).toBe("custom");
    expect(resolveClientId({ VDP_DISCORD_CLIENT_ID: "legacy" })).toBe("legacy");
    expect(resolveClientId({})).toBe(DEFAULT_CLIENT_ID);
    expect(DEFAULT_CLIENT_ID).toBe("1513103116684361829");
    expect(resolveBranding({}).useApplicationAssets).toBe(false);
    expect(resolveBranding({ OMP_DISCORD_CLIENT_ID: "custom" })).toEqual({
      clientId: "custom",
      useApplicationAssets: true,
    });
  });

  test("derives project names from common cwd shapes", () => {
    expect(projectNameFromCwd("C:/tmp/oh-my-pi/")).toBe("oh-my-pi");
    expect(projectNameFromCwd("/tmp/workspace")).toBe("workspace");
  });
});
