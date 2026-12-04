/**
 * Git-aware Powerline footer for pi.
 *
 * Shows the working directory, branch/detached HEAD, staged/modified/untracked
 * counts, upstream divergence, context usage, session cost, model/thinking level,
 * and whether pi is working. Git is refreshed after tool runs and every five seconds.
 */

import type {
  ExtensionAPI,
  ExtensionContext,
  SessionEntry,
  Theme,
  ThemeColor,
} from "@earendil-works/pi-coding-agent";
import { truncateToWidth, visibleWidth } from "@earendil-works/pi-tui";

const POWERLINE = "\ue0b0";
const REFRESH_INTERVAL_MS = 5_000;
const GIT_TIMEOUT_MS = 2_000;
const ANSI_CSI_PATTERN = new RegExp(`${String.fromCharCode(27)}\\[[0-?]*[ -/]*[@-~]`, "g");

type GitSummary = {
  branch: string;
  ahead: number;
  behind: number;
  staged: number;
  modified: number;
  untracked: number;
  conflicts: number;
};

type ThemeBg = Parameters<Theme["getBgAnsi"]>[0];

type Section = {
  bg: ThemeBg;
  fg: ThemeColor;
  text: string;
};

function clean(text: string): string {
  // Git ref names should not contain control characters, but sanitize all command
  // output before rendering it as terminal text anyway.
  return Array.from(text)
    .filter((character) => {
      const code = character.charCodeAt(0);
      return code > 0x1f && code !== 0x7f;
    })
    .join("")
    .trim();
}

function parseGitStatus(output: string, fallbackBranch: string | null): GitSummary | null {
  let branch = fallbackBranch ?? "detached";
  let ahead = 0;
  let behind = 0;
  let staged = 0;
  let modified = 0;
  let untracked = 0;
  let conflicts = 0;
  let isPorcelainV2 = false;

  for (const line of output.split("\n")) {
    if (line.startsWith("# branch.head ")) {
      isPorcelainV2 = true;
      const head = clean(line.slice("# branch.head ".length));
      branch = head === "(detached)" ? "detached" : head || branch;
      continue;
    }

    if (line.startsWith("# branch.ab ")) {
      const match = line.match(/^# branch\.ab \+(\d+) -(\d+)$/);
      if (match) {
        ahead = Number(match[1]);
        behind = Number(match[2]);
      }
      continue;
    }

    if (line.startsWith("? ")) {
      untracked++;
      continue;
    }

    // "1", "2", and "u" records use "<kind> <XY> ...".
    if (/^[12u] /.test(line)) {
      const xy = line.slice(2, 4);
      if (line[0] === "u" || xy.includes("U")) {
        conflicts++;
        continue;
      }
      if (xy[0] && xy[0] !== ".") staged++;
      if (xy[1] && xy[1] !== ".") modified++;
    }
  }

  return isPorcelainV2 ? { branch, ahead, behind, staged, modified, untracked, conflicts } : null;
}

function backgroundAsForeground(theme: Theme, background: ThemeBg): string {
  // Theme exposes background ANSI sequences. Powerline transitions need that
  // same color as a foreground sequence for the triangular separator.
  return theme.getBgAnsi(background).replace("\x1b[48", "\x1b[38");
}

function renderPowerline(theme: Theme, sections: Section[]): string {
  if (sections.length === 0) return "";

  let output = "";
  for (let index = 0; index < sections.length; index++) {
    const section = sections[index];
    if (!section) continue;

    if (index === 0) {
      output += theme.getBgAnsi(section.bg);
    } else {
      const previous = sections[index - 1];
      if (!previous) continue;
      output += backgroundAsForeground(theme, previous.bg);
      output += theme.getBgAnsi(section.bg);
      output += POWERLINE;
    }
    output += theme.getFgAnsi(section.fg);
    output += ` ${section.text} `;
  }

  const last = sections[sections.length - 1];
  if (!last) return "";
  return `${output}\x1b[0m${backgroundAsForeground(theme, last.bg)}${POWERLINE}\x1b[0m`;
}

function cap(text: string, width: number): string {
  return truncateToWidth(clean(text), width);
}

function formatPath(cwd: string, compact: boolean): string {
  const home = process.env.HOME;
  const display =
    home && (cwd === home || cwd.startsWith(`${home}/`)) ? `~${cwd.slice(home.length)}` : cwd;
  if (!compact) return cap(display || cwd, 30);

  const parts = display.split("/").filter(Boolean);
  return parts.at(-1) ?? display;
}

function gitLabel(git: GitSummary, detailed: boolean): string {
  let label = ` ${cap(git.branch, detailed ? 24 : 18)}`;
  if (!detailed) return label;

  if (git.conflicts) label += ` !${git.conflicts}`;
  if (git.staged) label += ` +${git.staged}`;
  if (git.modified) label += ` ~${git.modified}`;
  if (git.untracked) label += ` ?${git.untracked}`;
  if (git.ahead) label += ` ↑${git.ahead}`;
  if (git.behind) label += ` ↓${git.behind}`;
  if (!git.conflicts && !git.staged && !git.modified && !git.untracked) label += " ✓";
  return label;
}

function gitBackground(git: GitSummary): ThemeBg {
  if (git.conflicts) return "toolErrorBg";
  if (git.staged || git.modified || git.untracked) return "toolPendingBg";
  return "toolSuccessBg";
}

function contextSection(ctx: ExtensionContext): Section {
  const usage = ctx.getContextUsage();
  const percent = usage?.percent;
  const label = percent === null || percent === undefined ? "ctx ?" : `ctx ${percent.toFixed(0)}%`;
  const bg: ThemeBg =
    percent !== null && percent !== undefined && percent > 90
      ? "toolErrorBg"
      : percent !== null && percent !== undefined && percent > 70
        ? "toolPendingBg"
        : "customMessageBg";
  return { bg, fg: "text", text: label };
}

export function formatCost(cost: number): string {
  return `$${cost.toFixed(3)}`;
}

export function sessionCost(entries: readonly SessionEntry[]): number {
  let total = 0;

  for (const entry of entries) {
    if (entry.type === "usage") {
      total += entry.usage.cost.total;
    } else if (entry.type === "message") {
      if (entry.message.role === "assistant") {
        total += entry.message.usage.cost.total;
      } else if (entry.message.role === "toolResult" && entry.message.usage) {
        total += entry.message.usage.cost.total;
      }
    } else if ((entry.type === "branch_summary" || entry.type === "compaction") && entry.usage) {
      total += entry.usage.cost.total;
    }
  }

  return total;
}

function costSection(cost: number, compact: boolean): Section {
  const label = formatCost(cost);
  return {
    bg: "customMessageBg",
    fg: "text",
    text: compact ? label : `cost ${label}`,
  };
}

function modelSection(ctx: ExtensionContext, compact: boolean): Section {
  const model = ctx.model;
  const modelName = cap(model?.id ?? "no model", compact ? 18 : 32);
  const thinking = model?.reasoning ? ` · ${ctx.thinkingLevel ?? "off"}` : "";
  const provider = !compact && model ? `${model.provider}/` : "";
  return { bg: "userMessageBg", fg: "text", text: `${provider}${modelName}${thinking}` };
}

function extensionStatus(statuses: ReadonlyMap<string, string>): Section | undefined {
  if (statuses.size === 0) return undefined;
  const value = Array.from(statuses.values())
    .map((status) => clean(status.replace(ANSI_CSI_PATTERN, "")))
    .filter(Boolean)
    .join(" · ");
  return value ? { bg: "toolPendingBg", fg: "text", text: cap(value, 32) } : undefined;
}

export default function (pi: ExtensionAPI) {
  let git: GitSummary | null = null;
  let working = false;
  let disposed = true;
  let refreshing = false;
  let refreshQueued = false;
  let refreshTimer: ReturnType<typeof setTimeout> | null = null;
  let refreshInterval: ReturnType<typeof setInterval> | null = null;
  let requestRender: (() => void) | undefined;
  let activeCtx: ExtensionContext | undefined;
  let costCache: { sessionId: string; leafId: string | null; cost: number } | undefined;

  const refreshGit = async () => {
    if (disposed || refreshing || !activeCtx) {
      if (refreshing) refreshQueued = true;
      return;
    }

    refreshing = true;
    try {
      const result = await pi.exec(
        "git",
        [
          "-C",
          activeCtx.cwd,
          "--no-optional-locks",
          "status",
          "--porcelain=v2",
          "--branch",
          "--untracked-files=normal",
        ],
        { cwd: activeCtx.cwd, timeout: GIT_TIMEOUT_MS },
      );

      if (!disposed && !result.killed) {
        git = result.code === 0 ? parseGitStatus(result.stdout, null) : null;
        requestRender?.();
      }
    } finally {
      refreshing = false;
      if (refreshQueued && !disposed) {
        refreshQueued = false;
        void refreshGit();
      }
    }
  };

  const scheduleGitRefresh = () => {
    if (disposed || refreshTimer) return;
    refreshTimer = setTimeout(() => {
      refreshTimer = null;
      void refreshGit();
    }, 150);
  };

  const currentSessionCost = (ctx: ExtensionContext): number => {
    const sessionId = ctx.sessionManager.getSessionId();
    const leafId = ctx.sessionManager.getLeafId();
    if (costCache?.sessionId === sessionId && costCache.leafId === leafId) {
      return costCache.cost;
    }

    const cost = sessionCost(ctx.sessionManager.getEntries());
    costCache = { sessionId, leafId, cost };
    return cost;
  };

  const renderFooter = (
    theme: Theme,
    ctx: ExtensionContext,
    statuses: ReadonlyMap<string, string>,
    width: number,
  ): string => {
    const gitSection = git
      ? { bg: gitBackground(git), fg: "text" as const, text: gitLabel(git, true) }
      : undefined;
    const stateSection: Section = working
      ? { bg: "toolPendingBg", fg: "text", text: "● working" }
      : { bg: "toolSuccessBg", fg: "text", text: "● ready" };
    const cwdWide: Section = {
      bg: "selectedBg",
      fg: "text",
      text: `⌂ ${formatPath(ctx.cwd, false)}`,
    };
    const cwdCompact: Section = {
      bg: "selectedBg",
      fg: "text",
      text: `⌂ ${formatPath(ctx.cwd, true)}`,
    };
    const status = extensionStatus(statuses);
    const context = contextSection(ctx);
    const cost = currentSessionCost(ctx);
    const compactGitSection =
      git && gitSection ? { ...gitSection, text: gitLabel(git, false) } : undefined;

    const candidates: Section[][] = [
      [
        cwdWide,
        ...(gitSection ? [gitSection] : []),
        context,
        modelSection(ctx, false),
        costSection(cost, false),
        stateSection,
        ...(status ? [status] : []),
      ],
      [
        cwdCompact,
        ...(gitSection ? [gitSection] : []),
        context,
        modelSection(ctx, true),
        costSection(cost, true),
        stateSection,
      ],
      [
        ...(gitSection ? [gitSection] : [cwdCompact]),
        context,
        modelSection(ctx, true),
        costSection(cost, true),
        stateSection,
      ],
      [
        ...(compactGitSection ? [compactGitSection] : [cwdCompact]),
        modelSection(ctx, true),
        costSection(cost, true),
        stateSection,
      ],
      [
        ...(compactGitSection ? [compactGitSection] : []),
        modelSection(ctx, true),
        costSection(cost, true),
      ],
    ];

    for (const candidate of candidates) {
      const line = renderPowerline(theme, candidate);
      if (visibleWidth(line) <= width) return line;
    }

    return truncateToWidth(
      renderPowerline(theme, [{ bg: "selectedBg", fg: "text", text: "pi" }]),
      width,
      "",
    );
  };

  pi.on("session_start", (_event, ctx) => {
    disposed = false;
    activeCtx = ctx;
    working = !ctx.isIdle();
    git = null;

    if (ctx.mode !== "tui") return;

    ctx.ui.setFooter((tui, theme, footerData) => {
      let footerTheme = theme;
      requestRender = () => tui.requestRender();
      const unsubscribe = footerData.onBranchChange(() => scheduleGitRefresh());

      return {
        invalidate() {
          // Pi calls invalidate on theme changes; get the new live Theme before
          // the next render instead of retaining ANSI colors from the old one.
          footerTheme = ctx.ui.theme;
        },
        dispose() {
          unsubscribe();
          requestRender = undefined;
        },
        render(width: number): string[] {
          return [renderFooter(footerTheme, ctx, footerData.getExtensionStatuses(), width)];
        },
      };
    });

    void refreshGit();
    refreshInterval = setInterval(() => void refreshGit(), REFRESH_INTERVAL_MS);
  });

  pi.on("agent_start", () => {
    working = true;
    requestRender?.();
  });

  pi.on("agent_settled", () => {
    working = false;
    requestRender?.();
    scheduleGitRefresh();
  });

  pi.on("tool_execution_end", () => scheduleGitRefresh());
  pi.on("turn_end", () => requestRender?.());
  pi.on("model_select", () => requestRender?.());
  pi.on("thinking_level_select", () => requestRender?.());

  pi.registerCommand("gitbar", {
    description: "Refresh the git Powerline status bar",
    handler: async (_args, ctx) => {
      activeCtx = ctx;
      await refreshGit();
    },
  });

  pi.on("session_shutdown", () => {
    disposed = true;
    activeCtx = undefined;
    requestRender = undefined;
    if (refreshTimer) clearTimeout(refreshTimer);
    if (refreshInterval) clearInterval(refreshInterval);
    refreshTimer = null;
    refreshInterval = null;
    costCache = undefined;
  });
}
