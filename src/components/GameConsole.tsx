import { createEffect, createMemo, createSignal, For, onCleanup, Show } from "solid-js";
import {
  clearGameLogs,
  consoleOpen,
  gameLogs,
  gameRunning,
  launching,
  launchProgress,
  openLogsDir,
  saveConsoleLog,
  selectedVersion,
  setConsoleOpen,
  showToast,
} from "../store";
import { Close, Folder, Search } from "./Icons";
import type { GameLogLine } from "../types";

type ConsoleFilter = "all" | "game" | "launcher" | "errors";
type LevelFilter = "all" | "info" | "warn" | "error";

const FILTERS: { id: ConsoleFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "game", label: "Game" },
  { id: "launcher", label: "Launcher" },
  { id: "errors", label: "Errors" },
];

const LEVELS: { id: LevelFilter; label: string }[] = [
  { id: "all", label: "All levels" },
  { id: "info", label: "Info" },
  { id: "warn", label: "Warnings" },
  { id: "error", label: "Errors" },
];

// ANSI colour codes and stray carriage returns from Java tooling.
const ANSI = /\x1b\[[0-9;]*[A-Za-z]/g;

// Log4j configuration chatter and XML fragments. Minecraft sometimes prints
// these when a config is remapped or a third-party mod logs an XML tree; they
// are never useful in the launcher terminal. The toggle can reveal them.
const NOISE_PATTERNS: RegExp[] = [
  /log4j/i,
  /Log4Shell/i,
  /StatusLogger/i,
  /No appenders/i,
  /^\s*<\?xml/i,
  /^\s*<\/?(?:log4j|Configuration|Appenders?|Loggers?|Root|Console|File|PatternLayout|RollingRandomAccessFile|XMLLayout)\b/i,
];

function cleanLine(line: string): string {
  return line.replace(ANSI, "").replace(/\r/g, "").replace(/\u0000/g, "");
}

function isNoise(line: string): boolean {
  return NOISE_PATTERNS.some((pattern) => pattern.test(line));
}

function levelOf(line: string, stream: string): "info" | "warn" | "error" {
  if (stream === "stderr") return "error";
  if (/\b(FATAL|ERROR|SEVERE)\b/i.test(line)) return "error";
  if (/\bWARN(?:ING)?\b/i.test(line)) return "warn";
  return "info";
}

interface ConsoleLine extends Omit<GameLogLine, "line"> {
  text: string;
  level: "info" | "warn" | "error";
  noise: boolean;
}

function GameConsole() {
  let body: HTMLDivElement | undefined;
  const [follow, setFollow] = createSignal(true);
  const [filter, setFilter] = createSignal<ConsoleFilter>("all");
  const [levelFilter, setLevelFilter] = createSignal<LevelFilter>("all");
  const [search, setSearch] = createSignal("");
  const [hideNoise, setHideNoise] = createSignal(true);
  const [wrap, setWrap] = createSignal(true);

  const processed = createMemo<ConsoleLine[]>(() =>
    gameLogs().map((line) => {
      const text = cleanLine(line.line);
      return { ...line, text, level: levelOf(text, line.stream), noise: isNoise(text) };
    }),
  );

  const noiseCount = createMemo(() => processed().filter((line) => line.noise).length);

  const filteredLogs = createMemo(() => {
    const query = search().trim().toLowerCase();
    return processed().filter((line) => {
      if (hideNoise() && line.noise) return false;
      if (levelFilter() !== "all" && line.level !== levelFilter()) return false;
      switch (filter()) {
        case "game":
          if (line.stream !== "stdout" && line.stream !== "stderr") return false;
          break;
        case "launcher":
          if (line.stream !== "launcher") return false;
          break;
        case "errors":
          if (line.level !== "error") return false;
          break;
        default:
          break;
      }
      if (query && !line.text.toLowerCase().includes(query)) return false;
      return true;
    });
  });

  createEffect(() => {
    filteredLogs();
    if (consoleOpen() && body && follow()) body.scrollTop = body.scrollHeight;
  });

  const status = () => {
    if (gameRunning()) return `Running · pid ${gameRunning()?.pid}`;
    if (launching()) return launchProgress().message || "Starting…";
    return "Not running";
  };

  const onScroll = () => {
    if (!body) return;
    const atBottom = body.scrollHeight - body.scrollTop - body.clientHeight < 36;
    setFollow(atBottom);
  };

  function scrollToBottom() {
    setFollow(true);
    if (body) body.scrollTop = body.scrollHeight;
  }

  function logText() {
    return filteredLogs()
      .map((line) => `${line.time ?? ""} ${line.text}`.trim())
      .join("\n");
  }

  async function copyLogs() {
    try {
      await navigator.clipboard.writeText(logText());
      const count = filteredLogs().length;
      showToast(`Copied ${count} line${count === 1 ? "" : "s"} to the clipboard.`, "success");
    } catch {
      showToast("Could not copy the console.", "error");
    }
  }

  async function saveLogs() {
    const header = `FlintLauncher console · Minecraft ${selectedVersion()} · ${new Date().toLocaleString()}\n\n`;
    await saveConsoleLog(header + logText());
  }

  function tagFor(line: ConsoleLine) {
    if (line.stream === "stderr") return "ERR";
    if (line.stream === "stdout") return "GAME";
    return "FLINT";
  }

  function highlight(text: string) {
    const query = search().trim();
    if (!query) return text;
    const index = text.toLowerCase().indexOf(query.toLowerCase());
    if (index < 0) return text;
    return (
      <>
        {text.slice(0, index)}
        <mark class="console-hit">{text.slice(index, index + query.length)}</mark>
        {text.slice(index + query.length)}
      </>
    );
  }

  onCleanup(() => {
    setFollow(true);
  });

  return (
    <Show when={consoleOpen()}>
      <section class="game-console" aria-label="Minecraft console">
        <header class="game-console-head">
          <div class="game-console-title">
            <span
              class="game-console-dot"
              classList={{ "game-console-dot--live": Boolean(gameRunning()) || launching() }}
            />
            <strong>Terminal</strong>
            <span class="game-console-version">{selectedVersion()}</span>
            <span class="game-console-status">{status()}</span>
            <span class="game-console-count">
              {filteredLogs().length}
              <Show when={filteredLogs().length !== processed().length}>
                /{processed().length}
              </Show>{" "}
              lines
              <Show when={hideNoise() && noiseCount() > 0}>
                {" "}· {noiseCount()} filtered
              </Show>
            </span>
          </div>
          <div class="game-console-actions">
            <button type="button" class="link-button" onClick={openLogsDir}>
              <Folder size={13} />
              Logs
            </button>
            <button
              type="button"
              class="link-button"
              onClick={() => void saveLogs()}
              disabled={filteredLogs().length === 0}
            >
              Save
            </button>
            <button
              type="button"
              class="link-button"
              onClick={() => void copyLogs()}
              disabled={filteredLogs().length === 0}
            >
              Copy
            </button>
            <button type="button" class="link-button" onClick={clearGameLogs}>
              Clear
            </button>
            <button
              type="button"
              class="game-console-close"
              onClick={() => setConsoleOpen(false)}
              aria-label="Close console"
            >
              <Close size={14} />
            </button>
          </div>
        </header>

        <div class="game-console-tools">
          <label class="console-search">
            <Search size={13} />
            <input
              class="console-search-input"
              type="search"
              value={search()}
              placeholder="Filter lines…"
              aria-label="Search console output"
              spellcheck={false}
              onInput={(event) => setSearch(event.currentTarget.value)}
            />
          </label>
          <div class="game-console-filters" role="group" aria-label="Filter console output">
            <For each={FILTERS}>
              {(item) => (
                <button
                  type="button"
                  class="console-filter"
                  classList={{ "console-filter--active": filter() === item.id }}
                  onClick={() => setFilter(item.id)}
                >
                  {item.label}
                </button>
              )}
            </For>
          </div>
          <div class="game-console-tools-right">
            <select
              class="console-level-select"
              aria-label="Filter by log level"
              value={levelFilter()}
              onChange={(event) => setLevelFilter(event.currentTarget.value as LevelFilter)}
            >
              <For each={LEVELS}>
                {(level) => <option value={level.id}>{level.label}</option>}
              </For>
            </select>
            <button
              type="button"
              class="console-tool"
              classList={{ "console-tool--active": hideNoise() }}
              onClick={() => setHideNoise((value) => !value)}
              title="Hide Log4j and XML config noise"
              aria-pressed={hideNoise()}
            >
              No noise
            </button>
            <button
              type="button"
              class="console-tool"
              classList={{ "console-tool--active": !wrap() }}
              onClick={() => setWrap((value) => !value)}
              title="Toggle line wrapping"
            >
              No wrap
            </button>
            <Show when={!follow()}>
              <button type="button" class="console-tool console-tool--accent" onClick={scrollToBottom}>
                Jump to latest
              </button>
            </Show>
          </div>
        </div>

        <div
          class="game-console-body"
          classList={{ "game-console-body--nowrap": !wrap() }}
          ref={body}
          onScroll={onScroll}
          data-selectable
        >
          <Show
            when={filteredLogs().length > 0}
            fallback={
              <div class="game-console-empty">
                {gameLogs().length > 0
                  ? noiseCount() === gameLogs().length && hideNoise()
                    ? "Only launcher noise is hidden. Turn off “No noise” to see it."
                    : "No lines match this search or filter."
                  : launching() || gameRunning()
                    ? "Waiting for the game to write its first line…"
                    : "Press PLAY to launch Minecraft. Game output appears here, and launcher noise stays out of the way."}
              </div>
            }
          >
            <For each={filteredLogs()}>
              {(line) => (
                <div
                  class="game-console-line"
                  classList={{
                    "game-console-line--err": line.level === "error",
                    "game-console-line--warn": line.level === "warn",
                    "game-console-line--launcher": line.stream === "launcher",
                    "game-console-line--noise": line.noise,
                  }}
                >
                  <span class="game-console-time">{line.time ?? ""}</span>
                  <span
                    class="game-console-tag"
                    classList={{
                      "game-console-tag--err": line.level === "error",
                      "game-console-tag--warn": line.level === "warn",
                      "game-console-tag--launcher": line.stream === "launcher",
                    }}
                  >
                    {tagFor(line)}
                  </span>
                  <span class="game-console-text">{highlight(line.text)}</span>
                </div>
              )}
            </For>
          </Show>
        </div>
      </section>
    </Show>
  );
}

export default GameConsole;
