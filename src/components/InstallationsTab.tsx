import { createSignal, For, Show } from "solid-js";
import {
  gameDir,
  installedVersions,
  isInstalledCached,
  KNOWN_VERSIONS,
  launching,
  launchVersion,
  openGameDir,
  openInstallDialog,
  openVersionDir,
  selectedVersion,
  versionLabel,
} from "../store";
import Modal from "./Modal";
import { Folder, Plus } from "./Icons";
import grassIcon from "../assets/images/icon-grass.png";

function typeName(type: string) {
  if (type === "snapshot") return "Snapshot";
  if (type === "old_beta") return "Old beta";
  if (type === "old_alpha") return "Old alpha";
  return "Release";
}

function InstallationsTab() {
  const [pickerOpen, setPickerOpen] = createSignal(false);
  const [customVersion, setCustomVersion] = createSignal("");

  function chooseVersion(versionId: string) {
    setPickerOpen(false);
    openInstallDialog(versionId);
  }

  return (
    <div class="page">
      <div class="page-header">
        <div>
          <div class="page-eyebrow">JAVA EDITION</div>
          <h1 class="page-title">Installations</h1>
          <p class="page-subtitle">Install, find, and launch your Minecraft versions.</p>
        </div>
        <button type="button" class="btn btn--primary" onClick={() => setPickerOpen(true)}>
          <Plus size={16} />
          New installation
        </button>
      </div>

      <div class="installations-panel">
        <Show
          when={installedVersions().length > 0}
          fallback={
            <div class="empty-state">
              <img class="empty-state-icon" src={grassIcon} alt="" />
              <h2 class="empty-state-title">No installations yet</h2>
              <p class="empty-state-text">
                Minecraft isn’t installed in this launcher directory. Install a version to start
                playing. Nothing downloads until you confirm it.
              </p>
              <button
                type="button"
                class="btn btn--primary"
                onClick={() => openInstallDialog("26.3")}
              >
                Install Minecraft 26.3
              </button>
            </div>
          }
        >
          <div class="installation-list-head">
            <span>INSTALLATION</span>
            <span class="installation-head-actions">ACTIONS</span>
          </div>
          <For each={installedVersions()}>
            {(version) => (
              <div class="installation-row">
                <img class="installation-icon" src={grassIcon} alt="" />
                <div class="installation-copy">
                  <div class="installation-name">{versionLabel(version.id)}</div>
                  <div class="installation-meta">
                    Minecraft {version.id} · {typeName(version.type)}
                  </div>
                </div>
                <button
                  type="button"
                  class="icon-button installation-folder"
                  title="Open version folder"
                  onClick={() => openVersionDir(version.id)}
                >
                  <Folder size={17} />
                </button>
                <button
                  type="button"
                  class="btn btn--play"
                  disabled={launching() && selectedVersion() === version.id}
                  onClick={() => launchVersion(version.id)}
                >
                  {launching() && selectedVersion() === version.id ? "…" : "PLAY"}
                </button>
              </div>
            )}
          </For>
        </Show>
      </div>

      <div class="page-footer-row">
        <span>
          Game directory: <code>{gameDir() || "not set"}</code>
        </span>
        <button type="button" class="link-button" onClick={openGameDir}>
          Open folder
        </button>
      </div>

      <Show when={pickerOpen()}>
        <Modal
          title="New installation"
          subtitle="Choose a Minecraft version to install"
          width="540px"
          onClose={() => setPickerOpen(false)}
        >
          <div class="version-pick-list">
            <For each={KNOWN_VERSIONS}>
              {(known) => (
                <div class="version-pick-row">
                  <img class="version-pick-icon" src={grassIcon} alt="" />
                  <div class="version-pick-copy">
                    <div class="version-pick-label">{known.label}</div>
                    <div class="version-pick-id">Minecraft {known.id}</div>
                  </div>
                  <Show
                    when={isInstalledCached(known.id)}
                    fallback={
                      <button
                        type="button"
                        class="btn btn--small btn--primary"
                        onClick={() => chooseVersion(known.id)}
                      >
                        Install
                      </button>
                    }
                  >
                    <span class="version-pick-installed">Installed</span>
                  </Show>
                </div>
              )}
            </For>
          </div>

          <div class="custom-version">
            <label class="field-label" for="custom-version">
              OTHER VERSION ID
            </label>
            <div class="custom-version-row">
              <input
                id="custom-version"
                class="text-input"
                placeholder="e.g. 26.2"
                value={customVersion()}
                spellcheck={false}
                onInput={(event) => setCustomVersion(event.currentTarget.value)}
              />
              <button
                type="button"
                class="btn btn--small btn--ghost"
                disabled={!customVersion().trim()}
                onClick={() => chooseVersion(customVersion().trim())}
              >
                Continue
              </button>
            </div>
            <p class="field-hint">
              The version must be available in Mojang’s version manifest. Installation always asks
              for confirmation first.
            </p>
          </div>

          <div class="modal-actions">
            <button type="button" class="btn btn--ghost" onClick={() => setPickerOpen(false)}>
              Cancel
            </button>
            <button type="button" class="btn btn--ghost" onClick={openGameDir}>
              <Folder size={15} />
              Open game folder
            </button>
          </div>
        </Modal>
      </Show>
    </div>
  );
}

export default InstallationsTab;
