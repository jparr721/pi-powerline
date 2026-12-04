# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.2.0] - 2026-12-04

### Added

- Session cost section showing cumulative USD spend, including assistant messages, tool usage, compactions, and extension-recorded usage.
- Cost caching keyed by session and leaf so footer rendering does not rescan session history every frame.
- Unit coverage for cost formatting and aggregation.

## [0.1.0] - 2026-08-03

### Added

- Git-aware Powerline footer with directory, branch, worktree, divergence, context, model, thinking-level, working-state, and extension-status sections.
- Adaptive layouts that keep the footer within narrow terminal widths.
- Refreshes after session start, tool completion, agent settling, branch changes, and a five-second interval.
- `/gitbar` manual Git refresh command.
- Package validation, GitHub Actions CI, and release-package smoke coverage.

[0.2.0]: https://github.com/jparr721/pi-powerline/releases/tag/v0.2.0
[0.1.0]: https://github.com/jparr721/pi-powerline/releases/tag/v0.1.0
