import { Show } from "solid-js";
import {
  closeInstallDialog,
  installDialogOpen,
  installDone,
  installError,
  installPaused,
  installProgress,
  installRunning,
  installVersionId,
  launchVersion,
  pauseInstall,
  pendingLoaderInstall,
  resumeInstall,
  startInstall,
  stopInstall,
} from "../store";
import Modal from "./Modal";
import { Check, Download, Info, Pause, Stop } from "./Icons";
import grassIcon from "../assets/images/icon-grass.png";

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 MB";
  const mb = bytes / (1024 * 1024);
  if (mb >= 1024) return `${(mb / 1024).toFixed(2)} GB`;
  if (mb >= 10) return `${mb.toFixed(0)} MB`;
  return `${mb.toFixed(1)} MB`;
}

function InstallDialog() {
  const title = () => {
    const pending = pendingLoaderInstall();
    if (installDone()) return "Installation complete";
    if (pending) {
      return installRunning()
        ? `Installing ${pending.loader} ${pending.loaderVersion}`
        : `Install ${pending.loader} ${pending.loaderVersion} for ${pending.baseVersion}`;
    }
    if (installRunning()) return `Installing Minecraft ${installVersionId()}`;
    return `Install Minecraft ${installVersionId()}`;
  };

  const kindLabel = () => {
    const pending = pendingLoaderInstall();
    return pending
      ? `${pending.loader} ${pending.loaderVersion} for ${pending.baseVersion}`
      : "Java Edition · vanilla";
  };

  const progressWidth = () => `${Math.max(0, Math.min(100, installProgress().percent))}%`;

  function playNow() {
    closeInstallDialog();
    void launchVersion(installVersionId());
  }

  return (
    <Show when={installDialogOpen()}>
      <Modal
        title={title()}
        subtitle={pendingLoaderInstall() ? "Minecraft: Java Edition · mod loader" : "Minecraft: Java Edition"}
        width="480px"
        onClose={closeInstallDialog}
      >
        <Show
          when={!installDone()}
          fallback={
            <div class="install-state">
              <div class="install-success-icon">
                <Check size={30} />
              </div>
              <h3 class="install-state-title">Minecraft {installVersionId()} is ready</h3>
              <p class="install-state-text">
                The game is installed in your launcher directory. You can start it now or close
                this window and press PLAY later.
              </p>
              <div class="modal-actions">
                <button type="button" class="btn btn--ghost" onClick={closeInstallDialog}>
                  Done
                </button>
                <button type="button" class="btn btn--primary" onClick={playNow}>
                  Play now
                </button>
              </div>
            </div>
          }
        >
          <Show
            when={!installError()}
            fallback={
              <div class="install-state">
                <div class="install-error-icon">
                  <Info size={26} />
                </div>
                <h3 class="install-state-title">The installation didn’t finish</h3>
                <p class="install-state-text install-state-text--error">
                  {installError()?.summary}
                </p>
                <details class="install-details">
                  <summary>Technical details</summary>
                  <pre>{installError()?.details}</pre>
                </details>
                <div class="modal-actions">
                  <button type="button" class="btn btn--ghost" onClick={closeInstallDialog}>
                    Close
                  </button>
                  <button type="button" class="btn btn--primary" onClick={() => void startInstall()}>
                    Try again
                  </button>
                </div>
              </div>
            }
          >
            <Show
              when={installRunning()}
              fallback={
                <div class="install-confirm">
                  <div class="install-summary">
                    <img class="install-summary-icon" src={grassIcon} alt="" />
                    <div>
                      <div class="install-summary-version">Minecraft {installVersionId()}</div>
                      <div class="install-summary-kind">{kindLabel()}</div>
                    </div>
                  </div>

                  <p class="install-state-text">
                    {pendingLoaderInstall()
                      ? "FlintLauncher will install the base game, the loader, and everything they need."
                      : "This version is not installed yet. FlintLauncher will download the game client, libraries, and assets directly from Mojang."}
                  </p>

                  <ul class="install-list">
                    <li>
                      <Check size={14} /> Game client and libraries
                    </li>
                    <li>
                      <Check size={14} /> Sounds, languages, and textures
                    </li>
                    <li>
                      <Check size={14} /> Local metadata for offline launching
                    </li>
                  </ul>

                  <div class="install-note">
                    <Download size={16} />
                    <span>
                      Nothing is downloaded until you press <strong>Download &amp; install</strong>.
                      Expect a few hundred megabytes.
                    </span>
                  </div>

                  <div class="modal-actions">
                    <button type="button" class="btn btn--ghost" onClick={closeInstallDialog}>
                      Cancel
                    </button>
                    <button
                      type="button"
                      class="btn btn--primary"
                      onClick={() => void startInstall()}
                    >
                      <Download size={16} />
                      Download &amp; install
                    </button>
                  </div>
                </div>
              }
            >
              <div class="install-progress-view">
                <div class="install-progress-head">
                  <span class="install-progress-stage">
                    {installProgress().message || "Preparing installation…"}
                  </span>
                  <span class="install-progress-percent">{installProgress().percent}%</span>
                </div>
                <div
                  class="progress-track"
                  classList={{ "progress-track--indeterminate": installProgress().total === 0 }}
                  role="progressbar"
                  aria-valuemin="0"
                  aria-valuemax="100"
                  aria-valuenow={installProgress().percent}
                >
                  <div class="progress-fill" style={{ width: progressWidth() }} />
                </div>
                <Show when={installProgress().total > 0}>
                  <div class="install-progress-count">
                    {formatBytes(installProgress().current)} of {formatBytes(installProgress().total)}
                  </div>
                </Show>
                <div class="install-progress-actions">
                  <button
                    type="button"
                    class="btn btn--ghost"
                    onClick={() => void (installPaused() ? resumeInstall() : pauseInstall())}
                  >
                    <Show when={installPaused()} fallback={<Pause size={14} />}>
                      <Download size={14} />
                    </Show>
                    {installPaused() ? "Resume" : "Pause"}
                  </button>
                  <button type="button" class="btn btn--ghost" onClick={() => void stopInstall()}>
                    <Stop size={14} />
                    Stop
                  </button>
                  <button type="button" class="btn btn--ghost" onClick={closeInstallDialog}>
                    Hide
                  </button>
                </div>
                <p class="install-state-text install-state-text--muted">
                  The download continues in the bar at the bottom of the launcher while you browse.
                </p>
              </div>
            </Show>
          </Show>
        </Show>
      </Modal>
    </Show>
  );
}

export default InstallDialog;
