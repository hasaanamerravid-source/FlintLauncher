import { Show } from "solid-js";
import {
  dismissInstallBar,
  installBarDismissed,
  installDone,
  installEta,
  installError,
  installLabel,
  installProgress,
  installRunning,
  installSpeed,
  installVersionId,
  launchVersion,
  openLogsDir,
  retryInstall,
} from "../store";
import { Check, Close, Download, Info } from "./Icons";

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
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ${Math.ceil(seconds % 60)}s left`;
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

  const message = () => {
    if (installError()) return "Download interrupted";
    if (installDone()) return "Installation complete";
    const progress = installProgress();
    return progress.message || "Preparing download…";
  };

  return (
    <Show when={visible()}>
      <div
        class="download-bar"
        classList={{
          "download-bar--done": installDone() && !installRunning(),
          "download-bar--error": Boolean(installError()) && !installRunning(),
        }}
      >
        <div class="download-bar-icon">
          <Show when={installDone() && !installRunning()} fallback={<Download size={18} />}>
            <Check size={18} />
          </Show>
        </div>

        <div class="download-bar-main">
          <div class="download-bar-head">
            <span class="download-bar-title">
              {installRunning() ? `Downloading ${installLabel()}` : installDone() ? installLabel() : installLabel()}
            </span>
            <span class="download-bar-percent">
              {installRunning() ? `${Math.round(percent())}%` : installDone() ? "Ready" : "Error"}
            </span>
          </div>
          <div
            class="progress-track progress-track--bar"
            classList={{
              "progress-track--indeterminate":
                installRunning() && installProgress().total === 0 && installProgress().stage !== "preparing",
            }}
            role="progressbar"
            aria-valuemin="0"
            aria-valuemax="100"
            aria-valuenow={Math.round(percent())}
          >
            <div class="progress-fill" style={{ width: `${percent()}%` }} />
          </div>
          <div class="download-bar-meta">
            <span class="download-bar-message">{message()}</span>
            <Show when={installRunning() && installProgress().total > 0}>
              <span class="download-bar-stats">
                {formatBytes(installProgress().current)} / {formatBytes(installProgress().total)}
                <Show when={installSpeed() > 0}> · {formatBytes(installSpeed())}/s</Show>
                <Show when={formatEta(installEta())}>
                  {" "}· {formatEta(installEta())}
                </Show>
              </span>
            </Show>
          </div>
          <Show when={installError()}>
            <p class="download-bar-error">{installError()?.summary}</p>
          </Show>
        </div>

        <div class="download-bar-actions">
          <Show when={installDone() && !installRunning()}>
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
          <button
            type="button"
            class="download-bar-close"
            title={installRunning() ? "The download keeps running in the background" : "Dismiss"}
            onClick={dismissInstallBar}
            aria-label="Dismiss download bar"
          >
            <Close size={15} />
          </button>
        </div>
      </div>
    </Show>
  );
}

export default DownloadBar;
