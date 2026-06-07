# omp-discord-presence

Discord Rich Presence for Oh My Pi.

## Install

```sh
omp plugin install github:oldschoola/omp-discord-presence
```

Restart `omp` with the Discord desktop app open. Presence starts automatically.

## Use

```text
/discord-presence
/discord-presence off
/discord-presence on
```

The default Discord application shows the Oh My Pi name and icon. To use your own Discord app:

```sh
OMP_DISCORD_CLIENT_ID=your_discord_application_id omp
```

The status includes only high-level session details: project name, model, activity, context percentage, and file basenames. It does not send prompts, file contents, full paths, commands, or logs.

## Development

```sh
bun install
bun run check
```

`dist/index.js` is committed so GitHub installs work without a build step.

## License

MIT
