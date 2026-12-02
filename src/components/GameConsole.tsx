import { createEffect, For, onCleanup, Show } from "solid-js";
import {
  clearGameLogs,
  consoleOpen,
  gameLogs,
  gameRunning,
  launching,
  launchProgress,
  openLogsDir,
  selectedVersion,
  setConsoleOpen,
  showToast,
} from "../store";
import { Close, Folder } from "./Icons";

function GameConsole() {
  let body: HTMLDivElement | undefined;
  let stickToBottom = true;

  createEffect(() => {
    const lines = gameLogs();
    const running = gameRunning();
    const busy = launching();
    if (consoleOpen() && body && (lines.length || running || busy)) {
      if (stickToBottom) body.scrollTop = body.scrollHeight;
    }
  });

  const status = () => {
    if (gameRunning()) return `Running · pid ${gameRunning()?.pid}`;
    if (launching()) return launchProgress().message || "Starting…";
    return "Not running";
  };

  const onScroll = () => {
    if (!body) return;
    stickToBottom = body.scrollHeight - body.scrollTop - body.clientHeight < 36;
  };

  async function copyLogs() {
    const text = gameLogs()
      .map((line) => `${line.time ?? ""} ${line.line}`.trim())
      .join("\n");
    try {
      await navigator.clipboard.writeText(text);
      showToast("Console copied to the clipboard.", "success");
    } catch {
      showToast("Could not copy the console.", "error");
    }
  }

  onCleanup(() => {
    stickToBottom = true;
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
          </div>
          <div class="game-console-actions">
            <button type="button" class="link-button" onClick={openLogsDir}>
              <Folder size={13} />
              Open logs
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
        <div class="game-console-body" ref={body} onScroll={onScroll}>
          <Show
            when={gameLogs().length > 0}
            fallback={
              <div class="game-console-empty">
                {launching() || gameRunning()
                  ? "Waiting for the game to write its first line…"
                  : "Press PLAY to launch Minecraft. Launcher messages and game output appear here."}
              </div>
            }
          >
            <For each={gameLogs()}>
              {(line) => (
                <div
                  class="game-console-line"
                  classList={{
                    "game-console-line--err": line.stream === "stderr",
                    "game-console-line--launcher": line.stream === "launcher",
                  }}
                >
                  <span class="game-console-time">{line.time ?? ""}</span>
                  {line.line}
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
