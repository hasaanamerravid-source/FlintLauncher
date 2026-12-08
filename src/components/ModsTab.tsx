import { For, Show, createMemo, createSignal, onMount } from "solid-js";
import {
  checkModUpdates,
  installedMods,
  installedVersions,
  refreshInstalledMods,
  removeMod,
  scanMods,
  searchMods,
  selectedVersion,
  installMod,
  toggleMod,
  updateMod,
  openGameSubdir,
  type ModSafetyReport,
} from "../store";
import type { ModEntry, ModHit } from "../types";
import { Check, ExternalLink, Search, Trash } from "./Icons";

interface VersionChoice {
  id: string;
  game: string;
  loader: string;
}

const LOADERS = ["fabric", "quilt", "forge", "neoforge"] as const;
const SORTS = ["relevance", "downloads", "follows", "newest", "updated"] as const;

function parseVersionChoice(id: string): VersionChoice {
  const match = id.match(/^(.+?)-(fabric|quilt|forge|neoforge)-(.+)$/);
  if (match) return { id, game: match[1], loader: match[2] };
  return { id, game: id, loader: "vanilla" };
}

function formatDownloads(value: number) {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}K`;
  return String(value);
}

function formatSize(bytes: number) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 KB";
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function ModsTab() {
  const [query, setQuery] = createSignal("");
  const [results, setResults] = createSignal<ModHit[]>([]);
  const [loading, setLoading] = createSignal(false);
  const [searched, setSearched] = createSignal(false);
  const [installError, setInstallError] = createSignal("");
  const [installErrorDetails, setInstallErrorDetails] = createSignal("");
  const [instanceVersion, setInstanceVersion] = createSignal(selectedVersion());
  const [gameVersion, setGameVersion] = createSignal("");
  const [loader, setLoader] = createSignal("fabric");
  const [busyProjects, setBusyProjects] = createSignal<Set<string>>(new Set());
  const [sort, setSort] = createSignal<(typeof SORTS)[number]>("relevance");
  const [installedQuery, setInstalledQuery] = createSignal("");
  const [checkingUpdates, setCheckingUpdates] = createSignal(false);
  const [scanning, setScanning] = createSignal(false);
  const [scanReports, setScanReports] = createSignal<[string, ModSafetyReport][]>([]);

  const choices = createMemo<VersionChoice[]>(() =>
    installedVersions().map((version) => parseVersionChoice(version.id)),
  );

  onMount(() => {
    const current = parseVersionChoice(selectedVersion());
    const match =
      choices().find((choice) => choice.id === selectedVersion()) ??
      choices().find((choice) => choice.loader !== "vanilla") ??
      choices()[0];
    const instance = match?.id ?? current.id;
    setInstanceVersion(instance);
    syncFromInstance(instance);
    void refreshInstalledMods(instance);
  });

  function syncFromInstance(id: string) {
    const choice = parseVersionChoice(id);
    setGameVersion(choice.game);
    if (choice.loader !== "vanilla") setLoader(choice.loader);
  }

  function chooseInstance(id: string) {
    setInstanceVersion(id);
    syncFromInstance(id);
    void refreshInstalledMods(id);
  }

  const visibleInstalled = createMemo(() => {
    const q = installedQuery().toLowerCase().trim();
    let list: ModEntry[] = installedMods();
    if (q) {
      list = list.filter(
        (entry) =>
          entry.name.toLowerCase().includes(q) ||
          entry.file_name.toLowerCase().includes(q) ||
          (entry.title ?? "").toLowerCase().includes(q),
      );
    }
    return list;
  });

  async function runSearch() {
    if (loading()) return;
    setInstallError("");
    setInstallErrorDetails("");
    setSearched(false);
    setLoading(true);
    try {
      const hits = await searchMods({
        query: query().trim(),
        gameVersion: gameVersion(),
        loader: loader(),
        sort: sort(),
      });
      setResults(hits);
      setSearched(true);
    } catch (e) {
      setResults([]);
      setSearched(true);
      setInstallError("Couldn't search Modrinth. Check your connection and try again.");
      setInstallErrorDetails(String(e));
    } finally {
      setLoading(false);
    }
  }

  function markBusy(id: string, value: boolean) {
    setBusyProjects((current) => {
      const next = new Set(current);
      if (value) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  async function install(hit: ModHit) {
    if (busyProjects().has(hit.id)) return; // per-project; other mods can install
    markBusy(hit.id, true);
    setInstallError("");
    setInstallErrorDetails("");
    try {
      await installMod({
        projectId: hit.id,
        gameVersion: gameVersion(),
        loader: loader(),
        instanceVersion: instanceVersion(),
      });
    } catch (e) {
      setInstallError("Couldn't install this mod. Check your connection and try again.");
      setInstallErrorDetails(String(e));
    } finally {
      markBusy(hit.id, false);
    }
  }

  async function checkUpdates() {
    if (checkingUpdates()) return;
    setCheckingUpdates(true);
    setInstallError("");
    try {
      await checkModUpdates({
        versionId: instanceVersion(),
        gameVersion: gameVersion(),
        loader: loader(),
      });
    } finally {
      setCheckingUpdates(false);
    }
  }

  async function applyUpdate(entry: ModEntry) {
    if (!entry.project_id) return;
    if (busyProjects().has(entry.project_id)) return;
    markBusy(entry.project_id, true);
    try {
      await updateMod({
        versionId: instanceVersion(),
        projectId: entry.project_id,
        gameVersion: gameVersion(),
        loader: loader(),
      });
      await checkModUpdates({
        versionId: instanceVersion(),
        gameVersion: gameVersion(),
        loader: loader(),
      }).catch(() => []);
    } catch (e) {
      setInstallError("Couldn't update this mod. Check your connection and try again.");
      setInstallErrorDetails(String(e));
    } finally {
      markBusy(entry.project_id, false);
    }
  }

  async function runSafetyScan() {
    if (scanning()) return;
    setScanning(true);
    try {
      setScanReports(await scanMods(instanceVersion()));
    } finally {
      setScanning(false);
    }
  }

  function openModsFolder() {
    void openGameSubdir("mods", instanceVersion());
  }

  const updateCount = createMemo(() => installedMods().filter((m) => m.update_available).length);

  return (
    <div class="page">
      <div class="page-header">
        <div>
          <h1 class="page-title">Mods</h1>
          <p class="page-subtitle">
            Install verified mods from Modrinth into a per-version mods folder. Each installed
            version keeps its own mods, worlds, configs, packs, screenshots and logs.
          </p>
        </div>
        <button type="button" class="btn btn--ghost" onClick={openModsFolder}>
          Open mods folder
          <ExternalLink size={14} />
        </button>
      </div>

      <Show
        when={choices().length > 0}
        fallback={
          <div class="empty-state">
            <div class="empty-state-title">No versions installed</div>
            <p class="empty-state-text">
              Install Fabric, Quilt, Forge, or NeoForge from Installations first, then come back to
              add mods. Mods only load on a modded version.
            </p>
          </div>
        }
      >
        <div class="mods-toolbar">
          <label class="mods-select">
            <span>Instance</span>
            <select
              class="select-input"
              value={instanceVersion()}
              onChange={(event) => chooseInstance(event.currentTarget.value)}
            >
              <For each={choices()}>{(choice) => <option value={choice.id}>{choice.id}</option>}</For>
            </select>
          </label>

          <label class="mods-select">
            <span>Game version</span>
            <select
              class="select-input"
              value={gameVersion()}
              onChange={(event) => setGameVersion(event.currentTarget.value)}
            >
              <For each={[...new Set(choices().map((choice) => choice.game))]}>
                {(game) => <option value={game}>{game}</option>}
              </For>
              <Show when={gameVersion() && !choices().some((choice) => choice.game === gameVersion())}>
                <option value={gameVersion()}>{gameVersion()}</option>
              </Show>
            </select>
          </label>

          <label class="mods-select">
            <span>Loader</span>
            <select
              class="select-input"
              value={loader()}
              onChange={(event) => setLoader(event.currentTarget.value)}
            >
              <For each={LOADERS}>{(name) => <option value={name}>{name}</option>}</For>
            </select>
          </label>

          <label class="mods-select">
            <span>Sort</span>
            <select
              class="select-input"
              value={sort()}
              onChange={(event) => setSort(event.currentTarget.value as (typeof SORTS)[number])}
            >
              <For each={SORTS}>{(name) => <option value={name}>{name}</option>}</For>
            </select>
          </label>

          <form
            class="mods-search"
            onSubmit={(event) => {
              event.preventDefault();
              void runSearch();
            }}
          >
            <input
              class="text-input"
              type="search"
              placeholder="Search mods…"
              aria-label="Search Modrinth mods"
              value={query()}
              onInput={(event) => setQuery(event.currentTarget.value)}
            />
            <button type="submit" class="btn" disabled={loading()}>
              <Search size={14} />
              {loading() ? "Searching" : "Search"}
            </button>
          </form>
        </div>

        <p class="mods-target-note">
          Installing for <strong>Minecraft {gameVersion()}</strong> with <strong>{loader()}</strong>{" "}
          into <code>instances/{instanceVersion()}/mods/</code>.
        </p>

        <Show when={installError()}>
          <div class="inline-error" role="alert">
            <p class="inline-error-summary">{installError()}</p>
            <Show when={installErrorDetails()}>
              <details class="error-details">
                <summary>Details</summary>
                <pre>{installErrorDetails()}</pre>
              </details>
            </Show>
          </div>
        </Show>

        <div class="mods-columns">
          <section class="mods-section">
            <div class="mods-section-head">
              <h2>Available mods</h2>
              <Show when={searched()}>
                <span>
                  {results().length} result{results().length === 1 ? "" : "s"}
                </span>
              </Show>
            </div>

            <Show
              when={!loading()}
              fallback={<p class="mods-hint">Searching Modrinth…</p>}
            >
              <Show
                when={searched()}
                fallback={
                  <p class="mods-hint">
                    Search for a mod by name. Results are filtered to Minecraft {gameVersion()} and{" "}
                    {loader()}.
                  </p>
                }
              >
                <Show
                  when={results().length > 0}
                  fallback={
                    <p class="mods-hint">
                      No mods matched that search. Clear the query or check the Minecraft version +
                      loader.
                    </p>
                  }
                >
                  <div class="mods-results">
                    <For each={results()}>
                      {(hit) => (
                        <article class="mod-hit">
                          <Show when={hit.icon_url}>
                            <img class="mod-hit-icon" src={hit.icon_url ?? ""} alt="" />
                          </Show>
                          <div class="mod-hit-body">
                            <div class="mod-hit-title">
                              <h3>{hit.name}</h3>
                              <span>{formatDownloads(hit.downloads)} downloads</span>
                            </div>
                            <p class="mod-hit-author">by {hit.author}</p>
                            <p class="mod-hit-desc">{hit.description}</p>
                            <div class="mod-hit-foot">
                              <div class="mod-hit-tags">
                                <For each={hit.categories.slice(0, 4)}>
                                  {(category) => <span class="tag-chip">{category}</span>}
                                </For>
                              </div>
                              <button
                                type="button"
                                class="btn btn--small"
                                disabled={busyProjects().has(hit.id)}
                                onClick={() => void install(hit)}
                              >
                                {busyProjects().has(hit.id) ? "Installing…" : "Install"}
                              </button>
                            </div>
                          </div>
                        </article>
                      )}
                    </For>
                  </div>
                </Show>
              </Show>
            </Show>
          </section>

          <section class="mods-section">
            <div class="mods-section-head">
              <h2>Installed</h2>
              <span>
                {installedMods().length} file{installedMods().length === 1 ? "" : "s"}
                <Show when={updateCount() > 0}> · {updateCount()} update{updateCount() === 1 ? "" : "s"}</Show>
              </span>
            </div>

            <div class="mods-toolbar mods-toolbar--compact">
              <input
                class="text-input"
                type="search"
                placeholder="Filter installed…"
                value={installedQuery()}
                onInput={(event) => setInstalledQuery(event.currentTarget.value)}
                aria-label="Filter installed mods"
              />
              <button
                type="button"
                class="btn btn--small btn--ghost"
                disabled={checkingUpdates()}
                onClick={() => void checkUpdates()}
              >
                <Check size={14} />
                {checkingUpdates() ? "Checking…" : "Check for updates"}
              </button>
              <button
                type="button"
                class="btn btn--small btn--ghost"
                disabled={scanning()}
                onClick={() => void runSafetyScan()}
              >
                {scanning() ? "Scanning…" : "Scan installed"}
              </button>
            </div>

            <Show
              when={visibleInstalled().length > 0}
              fallback={
                <p class="mods-hint">
                  <Show
                    when={installedMods().length > 0}
                    fallback={
                      <>
                        No mods installed. Search Modrinth above to add one.
                      </>
                    }
                  >
                    <Show
                      when={installedQuery().trim()}
                      fallback={<>No installed mods.</>}
                    >
                      No installed mods match “{installedQuery()}”.{" "}
                      <button
                        type="button"
                        class="link-button"
                        onClick={() => setInstalledQuery("")}
                      >
                        Clear filter
                      </button>
                    </Show>
                  </Show>
                </p>
              }
            >
              <div class="installed-mods">
                <For each={visibleInstalled()}>
                  {(entry) => (
                    <div class="installed-mod" classList={{ disabled: !entry.enabled }}>
                      <div class="installed-mod-body">
                        <span class="installed-mod-name">
                          {entry.title || entry.name}
                          <Show when={entry.version_number}>
                            {" "}
                            <span class="tag-chip">{entry.version_number}</span>
                          </Show>
                        </span>
                        <span class="installed-mod-meta">
                          {formatSize(entry.size)} · {entry.enabled ? "enabled" : "disabled"}
                          <Show when={entry.source === "modrinth"}> · Modrinth</Show>
                          <Show when={!entry.source || entry.source === "local"}> · local</Show>
                          <Show when={entry.update_available}> · update available</Show>
                        </span>
                      </div>
                      <Show when={entry.update_available && entry.project_id}>
                        <button
                          type="button"
                          class="btn btn--small"
                          disabled={busyProjects().has(entry.project_id ?? "")}
                          onClick={() => void applyUpdate(entry)}
                        >
                          Update
                        </button>
                      </Show>
                      <button
                        type="button"
                        class="btn btn--small btn--ghost"
                        onClick={() => void toggleMod(entry, instanceVersion())}
                      >
                        {entry.enabled ? "Disable" : "Enable"}
                      </button>
                      <button
                        type="button"
                        class="icon-btn"
                        aria-label={`Delete ${entry.title || entry.name}`}
                        onClick={() => void removeMod(entry, instanceVersion())}
                      >
                        <Trash size={14} />
                      </button>
                    </div>
                  )}
                </For>
              </div>
            </Show>

            <Show when={scanReports().length > 0}>
              <div class="mods-safety-report">
                <h3>Safety scan</h3>
                <p class="mods-hint">
                  Conservative checks only; this is not an antivirus. Install mods you trust.
                </p>
                <For each={scanReports()}>
                  {([file, report]) => (
                    <div class="mods-safety-row" classList={{ blocked: !report.ok }}>
                      <strong>{file}</strong>
                      <span>{report.summary}</span>
                      <Show when={report.blocked.length > 0}>
                        <ul>
                          <For each={report.blocked}>{(finding) => <li>{finding}</li>}</For>
                        </ul>
                      </Show>
                      <Show when={report.warnings.length > 0}>
                        <ul>
                          <For each={report.warnings.slice(0, 5)}>{(finding) => <li>{finding}</li>}</For>
                        </ul>
                      </Show>
                    </div>
                  )}
                </For>
              </div>
            </Show>
          </section>
        </div>
      </Show>
    </div>
  );
}

export default ModsTab;
