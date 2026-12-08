import { Show } from "solid-js";
import {
  dismissInstallBar,
  installBarCollapsed,
  installBarDismissed,
  installDone,
  installEta,
  installError,
  installLabel,
  installPaused,
  installProgress,
  installRunning,
  installSpeed,
  installVersionId,
  launchVersion,
  openLogsDir,
  openVersionDir,
  pauseInstall,
  resumeInstall,
  retryInstall,
  stopInstall,
  toggleInstallBarCollapsed,
} from "../store";
import { Check, ChevronDown, ChevronUp, Close, Download, Folder, Info, Pause, Stop } from "./Icons";
import grassIcon from "../assets/images/icon-grass.png";

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 MB";
  const mb = bytes / (1024 * 1024);
  if (mb >= 1024) return `${(mb / 1024).toFixed(2)} GB`;
  if (mb >= 10) return `${mb.toFixed(0)} MB`;
  return `${mb.toFixed(1)} MB`;
}

function formatEta(seconds: number | null): string {
  if (!seconds || !Number.isFinite(seconds)) return "";
  if (seconds < 60) return `${Math.ceil(seconds)}s left`;
  const total = Math.ceil(seconds);
  const minutes = Math.floor(total / 60);
  const restSeconds = total % 60;
  if (minutes < 60) return `${minutes}m ${restSeconds}s left`;
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m left`;
}

function DownloadBar() {
  const visible = () =>
    !installBarDismissed() && (installRunning() || installDone() || installError() !== null);

  const percent = () => {
    const progress = installProgress();
    if (progress.total > 0) return Math.max(0, Math.min(100, progress.percent));
    return progress.stage === "preparing" ? 1 : 0;
  };

  const indeterminate = () =>
    installRunning() &&
    !installPaused() &&
    installProgress().total === 0 &&
    installProgress().stage !== "preparing";

  const message = () => {
    if (installError()) return "Download interrupted";
    if (installPaused()) return "Paused · resume whenever you are ready";
    if (installDone()) return "Installation complete";
    const progress = installProgress();
    return progress.message || "Preparing download…";
  };

  return (
    <Show when={visible()}>
      <Show
        when={!installBarCollapsed()}
        fallback={
          <div
            class="download-pill"
            classList={{
              "download-pill--done": installDone() && !installRunning(),
              "download-pill--error": Boolean(installError()) && !installRunning(),
              "download-pill--paused": installPaused(),
            }}
          >
            <img src={grassIcon} alt="" />
            <span class="download-pill-label" title={installLabel()}>{installLabel()}</span>
            <span class="download-pill-percent">
              {installRunning() ? `${Math.round(percent())}%` : installDone() ? "READY" : "ERROR"}
            </span>
            <button
              type="button"
              class="download-pill-expand"
              title="Show download details"
              onClick={toggleInstallBarCollapsed}
            >
              <ChevronUp size={15} />
            </button>
          </div>
        }
      >
      <div
        class="download-bar"
        classList={{
          "download-bar--done": installDone() && !installRunning(),
          "download-bar--error": Boolean(installError()) && !installRunning(),
          "download-bar--paused": installPaused(),
        }}
      >
        {/* Announce completion/failure without interrupting reading. */}
        <span class="sr-only" role="status" aria-live="polite">
          {installRunning()
            ? ""
            : installError()
              ? `Download failed. ${installError()?.summary ?? ""}`
              : installDone()
                ? `${installLabel()} is ready.`
                : ""}
        </span>
        <div class="download-bar-icon">
          <Show when={installDone() && !installRunning()} fallback={<img src={grassIcon} alt="" />}>
            <Check size={18} />
          </Show>
        </div>

        <div class="download-bar-main">
          <div class="download-bar-head">
            <div class="download-bar-heading">
              <span class="download-bar-eyebrow">MINECRAFT JAVA EDITION</span>
              <span class="download-bar-title" title={installLabel()}>{installLabel()}</span>
            </div>
            <span class="download-bar-percent">
              {installRunning()
                ? installPaused()
                  ? "PAUSED"
                  : `${Math.round(percent())}%`
                : installDone()
                  ? "READY"
                  : "ERROR"}
            </span>
          </div>
          <div
            class="progress-track progress-track--bar"
            classList={{
              "progress-track--indeterminate": indeterminate(),
              "progress-track--paused": installPaused(),
            }}
            role="progressbar"
            aria-label={installLabel()}
            aria-valuemin="0"
            aria-valuemax="100"
            aria-valuenow={Math.round(percent())}
            aria-valuetext={`${Math.round(percent())}% — ${message()}`}
          >
            <div
              class="progress-fill"
              style={
                indeterminate()
                  ? undefined
                  : {
                      width: "100%",
                      transform: `scaleX(${Math.max(0, Math.min(100, percent())) / 100})`,
                    }
              }
            />
          </div>
          <div class="download-bar-meta">
            <span
              class="download-bar-message"
              classList={{ "download-bar-message--error": Boolean(installError()) && !installRunning() }}
              title={installError()?.summary ?? message()}
            >
              {installError() && !installRunning() ? (installError()?.summary ?? "") : message()}
            </span>
            <Show when={installRunning() && installProgress().total > 0 && !installPaused()}>
              <span class="download-bar-stats">
                {formatBytes(installProgress().current)} / {formatBytes(installProgress().total)}
                <Show when={installSpeed() > 0}> · {formatBytes(installSpeed())}/s</Show>
                <Show when={formatEta(installEta())}> · {formatEta(installEta())}</Show>
              </span>
            </Show>
          </div>
        </div>

        <div class="download-bar-actions">
          <Show when={installRunning()}>
            <button
              type="button"
              class="btn btn--small btn--ghost"
              onClick={() => void (installPaused() ? resumeInstall() : pauseInstall())}
            >
              <Show when={installPaused()} fallback={<Pause size={13} />}>
                <Download size={13} />
              </Show>
              {installPaused() ? "Resume" : "Pause"}
            </button>
            <button
              type="button"
              class="btn btn--small btn--ghost download-bar-stop"
              onClick={() => void stopInstall()}
              title="Stop the download and keep files already downloaded"
            >
              <Stop size={13} />
              Stop
            </button>
            <button
              type="button"
              class="download-bar-close"
              title="Hide the download bar"
              onClick={toggleInstallBarCollapsed}
              aria-label="Hide the download bar"
            >
              <ChevronDown size={15} />
            </button>
          </Show>
          <Show when={installDone() && !installRunning()}>
            <button
              type="button"
              class="btn btn--small btn--ghost"
              onClick={() => void openVersionDir(installVersionId())}
              title="Open this version's folder"
            >
              <Folder size={13} />
              Files
            </button>
            <button
              type="button"
              class="btn btn--small btn--play"
              onClick={() => {
                const id = installVersionId();
                dismissInstallBar();
                void launchVersion(id);
              }}
            >
              PLAY
            </button>
          </Show>
          <Show when={installError() && !installRunning()}>
            <button type="button" class="btn btn--small btn--ghost" onClick={retryInstall}>
              Try again
            </button>
            <button type="button" class="btn btn--small btn--ghost" onClick={openLogsDir}>
              <Info size={14} />
              Logs
            </button>
          </Show>
          <Show when={!installRunning()}>
            <button
              type="button"
              class="download-bar-close"
              title="Dismiss"
              onClick={dismissInstallBar}
              aria-label="Dismiss download bar"
            >
              <Close size={15} />
            </button>
          </Show>
        </div>
      </div>
      </Show>
    </Show>
  );
}

export default DownloadBar;
