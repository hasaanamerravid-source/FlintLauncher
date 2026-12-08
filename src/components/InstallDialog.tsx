import { Show } from "solid-js";
import {
  closeInstallDialog,
  installDialogOpen,
  installVersionId,
  pendingLoaderInstall,
  startInstall,
} from "../store";
import Modal from "./Modal";
import { Check, Download } from "./Icons";
import grassIcon from "../assets/images/icon-grass.png";

function InstallDialog() {
  const title = () => {
    const pending = pendingLoaderInstall();
    if (pending) {
      return `Install ${pending.loader} ${pending.loaderVersion} for ${pending.baseVersion}`;
    }
    return `Install Minecraft ${installVersionId()}`;
  };

  const kindLabel = () => {
    const pending = pendingLoaderInstall();
    return pending
      ? `${pending.loader} ${pending.loaderVersion} for ${pending.baseVersion}`
      : "Java Edition · vanilla";
  };

  return (
    <Show when={installDialogOpen()}>
      <Modal
        title={title()}
        subtitle={pendingLoaderInstall() ? "Minecraft: Java Edition · mod loader" : "Minecraft: Java Edition"}
        width="480px"
        onClose={closeInstallDialog}
      >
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
              <Check size={14} /> Per-version instance folder
            </li>
            <li>
              <Check size={14} /> Local metadata for offline launching
            </li>
          </ul>

          <div class="install-note">
            <Download size={16} />
            <span>
              Nothing is downloaded until you press <strong>Download &amp; install</strong>. Expect a
              few hundred megabytes.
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
      </Modal>
    </Show>
  );
}

export default InstallDialog;
