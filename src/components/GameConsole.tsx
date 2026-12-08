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
import { Close, Folder } from "./Icons";

type ConsoleFilter = "all" | "game" | "launcher" | "errors";

const FILTERS: { id: ConsoleFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "game", label: "Game" },
  { id: "launcher", label: "Launcher" },
  { id: "errors", label: "Errors" },
];

function GameConsole() {
  let body: HTMLDivElement | undefined;
  const [follow, setFollow] = createSignal(true);
  const [filter, setFilter] = createSignal<ConsoleFilter>("all");
  const [wrap, setWrap] = createSignal(true);

  const filteredLogs = createMemo(() => {
    const lines = gameLogs();
    switch (filter()) {
      case "game":
        return lines.filter((line) => line.stream === "stdout" || line.stream === "stderr");
      case "launcher":
        return lines.filter((line) => line.stream === "launcher");
      case "errors":
        return lines.filter(
          (line) =>
            line.stream === "stderr" ||
            /\b(error|exception|failed|fatal|could not|cannot)\b/i.test(line.line),
        );
      default:
        return lines;
    }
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
    return gameLogs()
      .map((line) => `${line.time ?? ""} ${line.line}`.trim())
      .join("\n");
  }

  async function copyLogs() {
    try {
      await navigator.clipboard.writeText(logText());
      showToast("Console copied to the clipboard.", "success");
    } catch {
      showToast("Could not copy the console.", "error");
    }
  }

  async function saveLogs() {
    const header = `FlintLauncher console · Minecraft ${selectedVersion()} · ${new Date().toLocaleString()}\n\n`;
    await saveConsoleLog(header + logText());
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
            <strong>Minecraft console</strong>
            <span class="game-console-version">{selectedVersion()}</span>
            <span class="game-console-status">{status()}</span>
            <span class="game-console-count">{filteredLogs().length} lines</span>
          </div>
          <div class="game-console-actions">
            <button type="button" class="link-button" onClick={openLogsDir}>
              <Folder size={13} />
              Open logs
            </button>
            <button
              type="button"
              class="link-button"
              onClick={() => void saveLogs()}
              disabled={gameLogs().length === 0}
            >
              Save
            </button>
            <button
              type="button"
              class="link-button"
              onClick={() => void copyLogs()}
              disabled={gameLogs().length === 0}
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
        >
          <Show
            when={filteredLogs().length > 0}
            fallback={
              <div class="game-console-empty">
                {gameLogs().length > 0
                  ? "No lines match this filter."
                  : launching() || gameRunning()
                    ? "Waiting for the game to write its first line…"
                    : "Press PLAY to launch Minecraft. Launcher messages and game output appear here."}
              </div>
            }
          >
            <For each={filteredLogs()}>
              {(line) => (
                <div
                  class="game-console-line"
                  classList={{
                    "game-console-line--err": line.stream === "stderr",
                    "game-console-line--launcher": line.stream === "launcher",
                  }}
                >
                  <span class="game-console-time">{line.time ?? ""}</span>
                  <span class="game-console-text">{line.line}</span>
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
