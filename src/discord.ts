import { Client, type SetActivity } from "@xhayper/discord-rpc";
import type { PresencePayload } from "./presence";

const CONNECT_TIMEOUT_MS = 10_000;

function errorFromUnknown(error: unknown): Error {
  return error instanceof Error ? error : new Error(String(error));
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  const deferred = Promise.withResolvers<T>();
  const timer = setTimeout(() => deferred.reject(new Error(`${label} timed out`)), ms);

  promise.then(
    value => {
      clearTimeout(timer);
      deferred.resolve(value);
    },
    error => {
      clearTimeout(timer);
      deferred.reject(errorFromUnknown(error));
    },
  );

  return deferred.promise;
}

function toSetActivity(payload: PresencePayload): SetActivity {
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
    statusDisplayType: payload.statusDisplayType,
  };
}

export class DiscordPresence {
  #client: Client | undefined;
  #connected = false;
  #connecting = false;

  constructor(readonly clientId: string) {}

  get isConnected(): boolean {
    return this.#connected;
  }

  async #destroyClient(): Promise<void> {
    try {
      await this.#client?.destroy();
    } finally {
      this.#client = undefined;
      this.#connected = false;
    }
  }

  async #ensureClient(): Promise<boolean> {
    if (this.#connected && this.#client) return true;
    if (this.#connecting || this.clientId.length === 0) return false;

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
        await client.destroy().catch(() => undefined);
        throw errorFromUnknown(error);
      }

      const transport = client.transport as unknown as {
        socket?: { on(event: "error", handler: (error: unknown) => void): void };
      };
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

  async setActivity(payload: PresencePayload): Promise<void> {
    if (Object.keys(payload).length === 0) {
      await this.clearActivity();
      return;
    }
    if (!(await this.#ensureClient())) return;

    try {
      await this.#client?.user?.setActivity(toSetActivity(payload));
    } catch {
      this.#connected = false;
    }
  }

  async clearActivity(): Promise<void> {
    if (!this.#connected || !this.#client) return;
    try {
      await this.#client.user?.clearActivity();
    } catch {
      this.#connected = false;
    }
  }

  async destroy(): Promise<void> {
    await this.#destroyClient();
  }
}
