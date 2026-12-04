# pi-powerline

`pi-powerline` replaces Pi's interactive footer with a compact, Git-aware Powerline status bar.

It shows the working directory, branch or detached HEAD, staged/modified/untracked/conflict counts, upstream divergence, context usage, session cost, active model and thinking level, whether Pi is working, and other extension statuses. Git status refreshes at startup, after tool activity, and every five seconds while the session is open.

## Requirements and installation

- Node.js 22.19.0 or newer.
- A Pi release with package, extension, custom-footer, status, and session-lifecycle APIs. This release is validated against `@earendil-works/pi-coding-agent` 1.8.0.
- Git is optional. Outside a Git worktree, the footer simply omits Git details.

Pi packages execute code with the same system access as Pi. Review this repository, especially [`src/index.ts`](src/index.ts), before installing it.

Install the pinned v0.2.0 tag:

```bash
pi install git:github.com/jparr721/pi-powerline@v0.2.0
```

Pinned Git packages are not advanced by `pi update --extensions`. To update, inspect the new tag or commit and install that explicit ref:

```bash
pi install git:github.com/jparr721/pi-powerline@NEW_TAG_OR_COMMIT
```

Remove the configured package with:

```bash
pi remove git:github.com/jparr721/pi-powerline@v0.2.0
```

`pi uninstall` is an alias for `pi remove`.

## Usage

Restart Pi after installing the package. In TUI mode, `pi-powerline` replaces the standard footer automatically. It does not change Pi's behavior in print, JSON, or RPC modes.

Run `/gitbar` at any time to refresh the Git information immediately.

A terminal font with Powerline or Nerd Font glyphs is recommended for the `` branch marker and `` separators. The extension remains functional when those glyphs are not available.

## Footer contents

- **Directory** — abbreviated to `~` inside your home directory and further compacted on narrow terminals.
- **Git** — branch or detached HEAD; conflicts, staged, modified, and untracked counts; ahead/behind counts; or a clean marker.
- **Context** — current context-window utilization, with warning/error background thresholds at 70%/90%.
- **Model** — provider/model, where width permits, plus the active reasoning level.
- **Cost** — cumulative session price in USD, including assistant, tool, compaction, and extension-recorded usage.
- **State** — `ready` or `working`.
- **Extension status** — the aggregated status values from other extensions when the terminal is wide enough.

The footer progressively removes lower-priority detail to stay within the terminal width.

## Development

```bash
npm ci
npm run check
npm run pack:check
npm test
```

The package smoke test packs the release, installs it with Pi and its peers in a temporary npm project, then uses Pi's extension discovery to verify the `/gitbar` command loads without a model call.

## License

MIT
