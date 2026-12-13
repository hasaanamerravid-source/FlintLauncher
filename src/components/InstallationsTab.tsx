import { createMemo, createSignal, For, Show, createEffect } from "solid-js";
import {
  formatLastPlayed,
  formatPlaytime,
  gameDir,
  installedVersions,
  installationIcons,
  isInstalledCached,
  KNOWN_VERSIONS,
  launching,
  launchVersion,
  openGameDir,
  openInstanceDir,
  openVersionDir,
  playStatsFor,
  refreshInstalledVersions,
  selectedVersion,
  setInstallationIcon,
  versionLabel,
  fetchVersionManifest,
  fetchLoaderVersions,
  installLoader,
  openInstallDialog,
  uninstallVersion,
  repairVersion,
  gameRunning,
} from "../store";
import type { McVersion } from "../types";
import Modal from "./Modal";
import ToggleSwitch from "./ToggleSwitch";
import { Folder, Plus, Refresh, Trash } from "./Icons";
import grassIcon from "../assets/images/icon-grass.png";

const ICON_CHOICES = ["⛏️", "🌍", "🎮", "🧱", "🐉", "🌿"];

const LOADERS = [
  { id: "vanilla", label: "Vanilla" },
  { id: "fabric", label: "Fabric" },
  { id: "quilt", label: "Quilt" },
  { id: "forge", label: "Forge" },
  { id: "neoforge", label: "NeoForge" },
];

function typeName(type: string, versionId?: string) {
  const id = versionId?.toLowerCase() ?? "";
  for (const [key, label] of [
    ["fabric", "Fabric"],
    ["quilt", "Quilt"],
    ["neoforge", "NeoForge"],
    ["forge", "Forge"],
  ] as const) {
    if (id.includes(`-${key}-`)) return label;
  }
  if (type === "snapshot") return "Snapshot";
  if (type === "old_beta") return "Old beta";
  if (type === "old_alpha") return "Old alpha";
  return "Release";
}

function InstallationsTab() {
  const [pickerOpen, setPickerOpen] = createSignal(false);
  const [customVersion, setCustomVersion] = createSignal("");
  const [allVersions, setAllVersions] = createSignal<McVersion[]>([]);
  const [loadingVersions, setLoadingVersions] = createSignal(false);
  const [search, setSearch] = createSignal("");
  const [listSearch, setListSearch] = createSignal("");
  const [sortMode, setSortMode] = createSignal<"recent" | "name">("recent");
  const [loader, setLoader] = createSignal("vanilla");
  const [baseVersion, setBaseVersion] = createSignal(
    KNOWN_VERSIONS.find((version) => version.type === "release")?.id ?? "26.3",
  );
  const [loaderVersions, setLoaderVersions] = createSignal<string[]>([]);
  const [loaderVersion, setLoaderVersion] = createSignal("");
  const [loadingLoaders, setLoadingLoaders] = createSignal(false);
  const [confirmUninstall, setConfirmUninstall] = createSignal<McVersion | null>(null);
  const [deleteInstanceData, setDeleteInstanceData] = createSignal(false);
  const [confirmRepair, setConfirmRepair] = createSignal<McVersion | null>(null);
  const [latestRelease, setLatestRelease] = createSignal(
    KNOWN_VERSIONS.find((version) => version.type === "release")?.id ?? "26.3",
  );

  // The manifest is only cached in memory; when it has not loaded (offline),
  // fall back to the known versions for display. Keeping the fallback out of
  // allVersions lets the next open retry instead of sticking forever.
  const versionSource = createMemo<McVersion[]>(() =>
    allVersions().length > 0
      ? allVersions()
      : KNOWN_VERSIONS.map((version) => ({
          id: version.id,
          type: version.type as McVersion["type"],
          url: "",
          time: "",
          release_time: "",
        })),
  );

  createEffect(() => {
    if (pickerOpen()) {
      if (allVersions().length === 0) {
        setLoadingVersions(true);
        void fetchVersionManifest().then((m) => {
          if (m) {
            setAllVersions(m.versions);
            if (m.latest?.release) {
              setLatestRelease(m.latest.release);
            } else {
              const release = m.versions.find((version) => version.type === "release");
              if (release) setLatestRelease(release.id);
            }
            setBaseVersion((current) =>
              m.versions.some((version) => version.id === current)
                ? current
                : (m.latest?.release ??
                  m.versions.find((version) => version.type === "release")?.id ??
                  current),
            );
          } else {
            // Offline: keep the fallback out of allVersions so reopening the
            // picker retries the manifest fetch instead of sticking to the
            // hard-coded list until an app restart.
          }
          setLoadingVersions(false);
        });
      }
    }
  });

  createEffect(() => {
    const l = loader();
    const base = baseVersion();
    if (l !== "vanilla" && base) {
      const request = { l, base };
      setLoadingLoaders(true);
      void fetchLoaderVersions(l, base).then((vs) => {
        // Ignore stale responses.
        if (loader() !== request.l || baseVersion() !== request.base) return;
        setLoaderVersions(vs);
        // Every loader command returns newest-first now, so index 0 is the
        // current build. Picking the last one selected the oldest Fabric
        // loader (the meta API is newest-first).
        setLoaderVersion(vs[0] ?? "");
        setLoadingLoaders(false);
      });
    } else {
      setLoaderVersions([]);
      setLoaderVersion("");
    }
  });

  const filteredVersions = () => {
    const q = search().toLowerCase().trim();
    let list = versionSource();
    if (q) list = list.filter((v) => v.id.toLowerCase().includes(q));
    return list.slice(0, 80);
  };

  const visibleInstalled = createMemo(() => {
    const query = listSearch().toLowerCase().trim();
    let list = installedVersions();
    if (query) {
      list = list.filter(
        (version) =>
          version.id.toLowerCase().includes(query) ||
          versionLabel(version.id).toLowerCase().includes(query),
      );
    }
    if (sortMode() === "name") {
      list = [...list].sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }));
    } else {
      list = [...list].sort(
        (a, b) => (playStatsFor(b.id)?.lastPlayed ?? 0) - (playStatsFor(a.id)?.lastPlayed ?? 0),
      );
    }
    return list;
  });

  function chooseVersion(versionId: string) {
    setPickerOpen(false);
    openInstallDialog(versionId);
  }

  function chooseLoaderInstall() {
    const base = baseVersion();
    const lv = loaderVersion();
    const l = loader();
    if (!base || !lv) return;
    const versionId = `${base}-${l}-${lv}`;
    setPickerOpen(false);
    installLoader(versionId, base, l, lv);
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
                onClick={() => chooseVersion(latestRelease())}
              >
                Install Minecraft {latestRelease()}
              </button>
            </div>
          }
        >
          <div class="installation-toolbar">
            <input
              class="text-input installation-search"
              type="search"
              placeholder="Search installations…"
              value={listSearch()}
              onInput={(event) => setListSearch(event.currentTarget.value)}
              aria-label="Search installations"
            />
            <div class="installation-toolbar-actions">
              <select
                class="text-input installation-sort"
                value={sortMode()}
                onChange={(event) =>
                  setSortMode(event.currentTarget.value === "name" ? "name" : "recent")
                }
                aria-label="Sort installations"
              >
                <option value="recent">Recently played</option>
                <option value="name">Name</option>
              </select>
              <button
                type="button"
                class="icon-button"
                title="Rescan the versions folder"
                aria-label="Rescan the versions folder"
                onClick={() => void refreshInstalledVersions()}
              >
                <Refresh size={15} />
              </button>
            </div>
          </div>
          <div class="installation-list-head">
            <span>INSTALLATION</span>
            <span class="installation-head-actions">ACTIONS</span>
          </div>
          <Show
            when={visibleInstalled().length > 0}
            fallback={
              <div class="empty-state empty-state--compact">
                <p class="empty-state-text">
                  No installations match “{listSearch()}”.{" "}
                  <button type="button" class="link-button" onClick={() => setListSearch("")}>
                    Clear search
                  </button>
                </p>
              </div>
            }
          >
            <For each={visibleInstalled()}>
              {(version) => {
                const stats = () => playStatsFor(version.id);
                return (
                  <div class="installation-row">
                    <button
                      type="button"
                      class="installation-icon-button"
                      title="Change icon"
                      aria-label={`Change icon for ${versionLabel(version.id)}`}
                      onClick={() => {
                        const current = installationIcons()[version.id] || "🌿";
                        const idx = ICON_CHOICES.indexOf(current);
                        const next = ICON_CHOICES[(idx + 1) % ICON_CHOICES.length];
                        setInstallationIcon(version.id, next);
                      }}
                    >
                      {installationIcons()[version.id] || (
                        <img class="installation-icon" src={grassIcon} alt="" />
                      )}
                    </button>
                    <div class="installation-copy">
                      <div class="installation-name">{versionLabel(version.id)}</div>
                      <div class="installation-meta">
                        Minecraft {version.id} · {typeName(version.type, version.id)}
                        <Show when={version.incomplete}>
                          {" "}
                          <span class="tag-chip incomplete-chip">Incomplete</span>
                        </Show>
                        <Show when={stats()}>
                          {(record) => (
                            <span class="installation-history">
                              {" "}
                              · Last played {formatLastPlayed(record().lastPlayed)} ·{" "}
                              {formatPlaytime(record().seconds)} played
                            </span>
                          )}
                        </Show>
                      </div>
                    </div>
                    <div class="installation-actions">
                      <button
                        type="button"
                        class="icon-button installation-folder"
                        title="Open version folder"
                        aria-label="Open version folder"
                        onClick={() => openVersionDir(version.id)}
                      >
                        <Folder size={17} />
                      </button>
                      <button
                        type="button"
                        class="icon-button installation-folder"
                        title="Open per-version instance folder (mods, worlds, configs…)"
                        aria-label="Open per-version instance folder"
                        onClick={() => void openInstanceDir(version.id)}
                      >
                        <Folder size={17} />
                      </button>
                      <button
                        type="button"
                        class="btn btn--small btn--ghost installation-repair"
                        title="Re-check files and redownload anything missing or corrupt"
                        disabled={gameRunning()?.version_id === version.id}
                        onClick={() => setConfirmRepair(version)}
                      >
                        Verify / Repair
                      </button>
                      <button
                        type="button"
                        class="icon-button icon-button--danger"
                        title={
                          gameRunning()?.version_id === version.id
                            ? "Close Minecraft before removing this version"
                            : "Uninstall this version"
                        }
                        disabled={gameRunning()?.version_id === version.id}
                        onClick={() => {
                          setDeleteInstanceData(false);
                          setConfirmUninstall(version);
                        }}
                      >
                        <Trash size={16} />
                      </button>
                      <button
                        type="button"
                        class="btn btn--play"
                        disabled={
                          version.incomplete ||
                          (launching() && selectedVersion() === version.id) ||
                          Boolean(gameRunning())
                        }
                        onClick={() => launchVersion(version.id)}
                        title={
                          version.incomplete
                            ? "Incomplete install; run Verify / Repair first"
                            : undefined
                        }
                      >
                        {gameRunning()?.version_id === version.id
                          ? "RUNNING"
                          : launching() && selectedVersion() === version.id
                            ? "…"
                            : version.incomplete
                              ? "INCOMPLETE"
                              : "PLAY"}
                      </button>
                    </div>
                  </div>
                );
              }}
            </For>
          </Show>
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
          subtitle="Choose a Minecraft version and optional mod loader"
          width="620px"
          onClose={() => setPickerOpen(false)}
        >
          <div class="loader-tabs">
            <For each={LOADERS}>
              {(l) => (
                <button
                  type="button"
                  class="loader-tab"
                  classList={{ "loader-tab--active": loader() === l.id }}
                  onClick={() => setLoader(l.id)}
                >
                  {l.label}
                </button>
              )}
            </For>
          </div>

          <Show when={loader() === "vanilla"}>
            <input
              class="text-input"
              placeholder="Search versions…"
              aria-label="Search Minecraft versions"
              value={search()}
              onInput={(e) => setSearch(e.currentTarget.value)}
            />
            <div class="version-pick-list version-pick-list--scroll">
              <Show when={!loadingVersions()} fallback={<p class="field-hint">Loading versions…</p>}>
                <For each={filteredVersions()}>
                  {(v) => (
                    <div class="version-pick-row">
                      <img class="version-pick-icon" src={grassIcon} alt="" />
                      <div class="version-pick-copy">
                        <div class="version-pick-label">{v.id}</div>
                        <div class="version-pick-id">{typeName(v.type, v.id)}</div>
                      </div>
                      <Show
                        when={isInstalledCached(v.id)}
                        fallback={
                          <button
                            type="button"
                            class="btn btn--small btn--primary"
                            onClick={() => chooseVersion(v.id)}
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
              </Show>
            </div>
          </Show>

          <Show when={loader() !== "vanilla"}>
            <div class="field">
              <label class="field-label" for="base-version">
                BASE MINECRAFT VERSION
              </label>
              <select
                id="base-version"
                class="text-input"
                value={baseVersion()}
                onChange={(e) => setBaseVersion(e.currentTarget.value)}
              >
                <For each={versionSource().filter((v) => v.type === "release")}>
                  {(v) => <option value={v.id}>{v.id}</option>}
                </For>
              </select>
            </div>
            <div class="field">
              <label class="field-label" for="loader-version">
                {loader().toUpperCase()} VERSION
              </label>
              <Show
                when={!loadingLoaders()}
                fallback={<p class="field-hint">Loading loader versions…</p>}
              >
                <select
                  id="loader-version"
                  class="text-input"
                  value={loaderVersion()}
                  onChange={(e) => setLoaderVersion(e.currentTarget.value)}
                >
                  <For each={loaderVersions()}>
                    {(v) => <option value={v}>{v}</option>}
                  </For>
                </select>
              </Show>
            </div>
            <p class="field-hint">
              Installs {loader()} {loaderVersion()} on top of Minecraft {baseVersion()}. Loader
              files are stored under versions/ in your game folder.
            </p>
            <div class="modal-actions">
              <button
                type="button"
                class="btn btn--primary"
                disabled={!baseVersion() || !loaderVersion()}
                onClick={chooseLoaderInstall}
              >
                Install
              </button>
            </div>
          </Show>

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

      <Show when={confirmRepair()}>
        {(version) => (
          <Modal
            title={`Repair Minecraft ${version().id}?`}
            subtitle="Files are re-downloaded when missing or corrupt"
            width="430px"
            onClose={() => setConfirmRepair(null)}
          >
            <p class="install-state-text">
              FlintLauncher re-checks this version's files and re-downloads only what is missing or
              corrupt. Shared libraries, assets, worlds, and other installed versions are not
              touched.
            </p>
            <div class="modal-actions">
              <button
                type="button"
                class="btn btn--ghost"
                onClick={() => setConfirmRepair(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                class="btn btn--primary"
                onClick={() => {
                  const id = version().id;
                  setConfirmRepair(null);
                  void repairVersion(id);
                }}
              >
                Verify / Repair
              </button>
            </div>
          </Modal>
        )}
      </Show>

      <Show when={confirmUninstall()}>
        {(version) => (
          <Modal
            title={`Remove Minecraft ${version().id}?`}
            subtitle="This cannot be undone"
            width="430px"
            onClose={() => setConfirmUninstall(null)}
          >
            <p class="install-state-text">
              The version folder will be deleted. Shared libraries, assets, and other installed
              versions are not touched. Worlds, mods and configs are kept unless you delete the
              instance data below.
            </p>
            <div class="settings-inline settings-inline--between">
              <div class="status-copy">
                <strong>Delete instance data</strong>
                <span>Worlds, mods, configs, screenshots and logs for this version.</span>
              </div>
              <ToggleSwitch
                checked={deleteInstanceData()}
                onChange={setDeleteInstanceData}
                label="Delete instance data"
              />
            </div>
            <div class="modal-actions">
              <button
                type="button"
                class="btn btn--ghost"
                onClick={() => setConfirmUninstall(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                class="btn btn--danger"
                onClick={() => {
                  const id = version().id;
                  const wipe = deleteInstanceData();
                  setConfirmUninstall(null);
                  void uninstallVersion(id, wipe);
                }}
              >
                <Trash size={15} />
                Remove version
              </button>
            </div>
          </Modal>
        )}
      </Show>
    </div>
  );
}

export default InstallationsTab;
