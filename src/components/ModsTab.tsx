import { For, Show, createEffect, createMemo, createSignal, onMount } from "solid-js";
import {
  checkModUpdates,
  fetchModProject,
  fetchModProjectVersions,
  installedMods,
  installedVersions,
  installMod,
  modProgress,
  openExternal,
  openGameSubdir,
  refreshInstalledMods,
  removeMod,
  scanMods,
  searchMods,
  selectedVersion,
  toggleMod,
  updateMod,
  type ModSafetyReport,
} from "../store";
import type {
  ModEntry,
  ModHit,
  ModProjectDetail,
  ModVersionSummary,
} from "../types";
import Modal from "./Modal";
import {
  Check,
  Download,
  ExternalLink,
  Folder,
  Plus,
  Refresh,
  Search,
  Trash,
  User,
} from "./Icons";

interface VersionChoice {
  id: string;
  game: string;
  loader: string;
}

type ModsView = "browse" | "installed" | "updates";

const SORTS = ["relevance", "downloads", "follows", "newest", "updated"] as const;
const SORT_LABELS: Record<(typeof SORTS)[number], string> = {
  relevance: "Relevance",
  downloads: "Downloads",
  follows: "Followers",
  newest: "Newest",
  updated: "Recently updated",
};

const CATEGORIES: { id: string; label: string }[] = [
  { id: "", label: "All" },
  { id: "performance", label: "Performance" },
  { id: "optimization", label: "Optimization" },
  { id: "technology", label: "Technology" },
  { id: "magic", label: "Magic" },
  { id: "adventure", label: "Adventure" },
  { id: "worldgen", label: "Worldgen" },
  { id: "decoration", label: "Decoration" },
  { id: "storage", label: "Storage" },
  { id: "equipment", label: "Equipment" },
  { id: "library", label: "Libraries" },
  { id: "utility", label: "Utility" },
];

const PAGE_SIZE = 20;

function parseVersionChoice(id: string): VersionChoice {
  const match = id.match(/^(.+?)-(fabric|quilt|forge|neoforge)-(.+)$/);
  if (match) return { id, game: match[1], loader: match[2] };
  return { id, game: id, loader: "vanilla" };
}

function loaderLabel(loader: string): string {
  const names: Record<string, string> = {
    fabric: "Fabric",
    quilt: "Quilt",
    forge: "Forge",
    neoforge: "NeoForge",
    vanilla: "Vanilla",
  };
  return names[loader] ?? loader;
}

function formatDownloads(value: number) {
  if (value >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(1)}B`;
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}K`;
  return String(value);
}

function formatSize(bytes: number) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 KB";
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function formatDate(value: string) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

/** Modrinth bodies are Markdown. Rendering them raw leaves `#`, image markup
 * and HTML tags in the dialog, so flatten the common syntax to plain text. */
function plainBody(markdown: string) {
  const text = markdown
    .replace(/<img[^>]*>/gi, "")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/<[^>]+>/g, "")
    .replace(/^#{1,6}\s*/gm, "")
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/__(.+?)__/g, "$1")
    .replace(/`{1,3}([^`]*)`{1,3}/g, "$1")
    .replace(/^\s*([-*+]|\d+\.)\s+/gm, "• ")
    .replace(/^\s*>\s?/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return text.length > 6000 ? `${text.slice(0, 6000).trimEnd()}…` : text;
}

function ModsTab() {
  const [view, setView] = createSignal<ModsView>("browse");
  const [query, setQuery] = createSignal("");
  const [results, setResults] = createSignal<ModHit[]>([]);
  const [loading, setLoading] = createSignal(false);
  const [loadingMore, setLoadingMore] = createSignal(false);
  const [searched, setSearched] = createSignal(false);
  const [installError, setInstallError] = createSignal("");
  const [installErrorDetails, setInstallErrorDetails] = createSignal("");
  const [instanceVersion, setInstanceVersion] = createSignal(selectedVersion());
  const [gameVersion, setGameVersion] = createSignal("");
  const [loader, setLoader] = createSignal("fabric");
  const [busyProjects, setBusyProjects] = createSignal<Set<string>>(new Set());
  const [sort, setSort] = createSignal<(typeof SORTS)[number]>("relevance");
  const [category, setCategory] = createSignal("");
  const [installedQuery, setInstalledQuery] = createSignal("");
  const [checkingUpdates, setCheckingUpdates] = createSignal(false);
  const [updatingAll, setUpdatingAll] = createSignal(false);
  const [scanning, setScanning] = createSignal(false);
  const [scanReports, setScanReports] = createSignal<[string, ModSafetyReport][]>([]);

  // Project detail dialog.
  const [detailOpen, setDetailOpen] = createSignal(false);
  const [detailHit, setDetailHit] = createSignal<ModHit | null>(null);
  const [detailProject, setDetailProject] = createSignal<ModProjectDetail | null>(null);
  const [detailVersions, setDetailVersions] = createSignal<ModVersionSummary[]>([]);
  const [detailLoading, setDetailLoading] = createSignal(false);
  const [detailError, setDetailError] = createSignal("");
  const [pickedVersion, setPickedVersion] = createSignal("");

  const choices = createMemo<VersionChoice[]>(() =>
    installedVersions().map((version) => parseVersionChoice(version.id)),
  );

  const installedIds = createMemo(() => {
    const set = new Set<string>();
    for (const entry of installedMods()) {
      if (entry.project_id) set.add(entry.project_id);
    }
    return set;
  });

  const updateCount = createMemo(() => installedMods().filter((m) => m.update_available).length);
  const dependencyCount = createMemo(
    () => installedMods().filter((m) => m.installed_as_dependency).length,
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
    if (choices().length > 0) void runSearch();
  });

  // Installations are loaded asynchronously. If this tab mounted before the
  // list arrived, adopt a real instance as soon as one is available instead of
  // searching for a version that does not exist.
  createEffect(() => {
    const list = choices();
    if (list.length === 0) return;
    if (list.some((choice) => choice.id === instanceVersion())) return;
    const preferred =
      list.find((choice) => choice.id === selectedVersion()) ??
      list.find((choice) => choice.loader !== "vanilla") ??
      list[0];
    if (!preferred) return;
    setInstanceVersion(preferred.id);
    syncFromInstance(preferred.id);
    void refreshInstalledMods(preferred.id);
    if (!searched()) void runSearch();
  });

  function syncFromInstance(id: string) {
    const choice = parseVersionChoice(id);
    setGameVersion(choice.game);
    setLoader(choice.loader);
  }

  function chooseInstance(id: string) {
    setInstanceVersion(id);
    syncFromInstance(id);
    setSearched(false);
    setResults([]);
    setScanReports([]);
    setPickedVersion("");
    void refreshInstalledMods(id);
    if (view() === "browse") void runSearch();
  }

  function markBusy(id: string, value: boolean) {
    setBusyProjects((current) => {
      const next = new Set(current);
      if (value) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  // Every search gets a generation. A slower, older request must never
  // overwrite the results of a newer filter/sort change.
  let searchGeneration = 0;

  async function runSearch(append = false) {
    if (append && (loading() || loadingMore())) return;
    const generation = ++searchGeneration;
    if (append) setLoadingMore(true);
    else {
      setLoading(true);
      setSearched(false);
    }
    setInstallError("");
    setInstallErrorDetails("");
    try {
      const offset = append ? results().length : 0;
      const hits = await searchMods({
        query: query().trim(),
        gameVersion: gameVersion(),
        loader: loader(),
        sort: sort(),
        category: category(),
        offset,
      });
      if (generation !== searchGeneration) return;
      setResults((previous) => (append ? [...previous, ...hits] : hits));
      setSearched(true);
    } catch (e) {
      if (generation !== searchGeneration) return;
      if (!append) setResults([]);
      setSearched(true);
      setInstallError("Couldn't search Modrinth. Check your connection and try again.");
      setInstallErrorDetails(String(e));
    } finally {
      if (generation === searchGeneration) {
        setLoading(false);
        setLoadingMore(false);
      }
    }
  }

  function chooseCategory(id: string) {
    setCategory(id);
    void runSearch();
  }

  async function install(hit: ModHit, versionId?: string | null) {
    if (busyProjects().has(hit.id)) return;
    markBusy(hit.id, true);
    setInstallError("");
    setInstallErrorDetails("");
    try {
      await installMod({
        projectId: hit.id,
        versionId: versionId ?? null,
        gameVersion: gameVersion(),
        loader: loader(),
        instanceVersion: instanceVersion(),
      });
    } catch (e) {
      setInstallError("Couldn't install this mod. Check the connection and try again.");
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
    const instance = instanceVersion();
    const game = gameVersion();
    const modLoader = loader();
    markBusy(entry.project_id, true);
    try {
      await updateMod({
        versionId: instance,
        projectId: entry.project_id,
        gameVersion: game,
        loader: modLoader,
      });
      await checkModUpdates({
        versionId: instance,
        gameVersion: game,
        loader: modLoader,
      }).catch(() => []);
    } catch (e) {
      setInstallError("Couldn't update this mod. Check the connection and try again.");
      setInstallErrorDetails(String(e));
    } finally {
      markBusy(entry.project_id, false);
    }
  }

  async function updateAll() {
    if (updatingAll()) return;
    const targets = installedMods().filter((entry) => entry.update_available && entry.project_id);
    if (targets.length === 0) return;
    // Pin the instance for the whole batch: switching instances mid-loop must
    // not install the remaining updates somewhere else.
    const instance = instanceVersion();
    const game = gameVersion();
    const modLoader = loader();
    setUpdatingAll(true);
    setInstallError("");
    try {
      for (const entry of targets) {
        if (!entry.project_id) continue;
        markBusy(entry.project_id, true);
        try {
          await updateMod({
            versionId: instance,
            projectId: entry.project_id,
            gameVersion: game,
            loader: modLoader,
          });
        } finally {
          markBusy(entry.project_id, false);
        }
      }
      await checkModUpdates({
        versionId: instance,
        gameVersion: game,
        loader: modLoader,
      }).catch(() => []);
    } catch (e) {
      setInstallError("Some mods could not be updated. Check the details below.");
      setInstallErrorDetails(String(e));
    } finally {
      setUpdatingAll(false);
    }
  }

  async function openDetail(hit: ModHit) {
    setDetailHit(hit);
    setDetailOpen(true);
    setDetailProject(null);
    setDetailVersions([]);
    setDetailError("");
    setPickedVersion("");
    setDetailLoading(true);
    try {
      const [project, versions] = await Promise.all([
        fetchModProject(hit.id),
        fetchModProjectVersions({
          projectId: hit.id,
          gameVersion: gameVersion(),
          loader: loader(),
        }),
      ]);
      // The dialog may have been closed or reopened for another project while
      // these requests were in flight.
      if (detailHit()?.id !== hit.id) return;
      setDetailProject(project);
      setDetailVersions(versions);
    } catch (e) {
      if (detailHit()?.id === hit.id) setDetailError(String(e));
    } finally {
      if (detailHit()?.id === hit.id) setDetailLoading(false);
    }
  }

  function closeDetail() {
    setDetailOpen(false);
    setDetailHit(null);
    setDetailProject(null);
    setDetailVersions([]);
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

  const visibleInstalled = createMemo(() => {
    const q = installedQuery().toLowerCase().trim();
    let list: ModEntry[] = installedMods();
    if (view() === "updates") list = list.filter((entry) => entry.update_available);
    if (q) {
      list = list.filter(
        (entry) =>
          entry.name.toLowerCase().includes(q) ||
          entry.file_name.toLowerCase().includes(q) ||
          (entry.title ?? "").toLowerCase().includes(q) ||
          (entry.description ?? "").toLowerCase().includes(q),
      );
    }
    return list;
  });

  const hasMore = createMemo(() => results().length > 0 && results().length % PAGE_SIZE === 0);

  return (
    <div class="page mods-page">
      <div class="page-header">
        <div>
          <h1 class="page-title">Mods</h1>
          <p class="page-subtitle">
            Browse Modrinth, install mods with their required dependencies, and manage each
            per-version mods folder.
          </p>
        </div>
        <button type="button" class="btn btn--ghost" onClick={openModsFolder}>
          <Folder size={14} />
          Open mods folder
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
        <div class="mods-instance-bar">
          <label class="mods-instance-picker">
            <span>INSTANCE</span>
            <select
              class="select-input"
              value={instanceVersion()}
              onChange={(event) => chooseInstance(event.currentTarget.value)}
            >
              <For each={choices()}>
                {(choice) => (
                  <option value={choice.id}>
                    {choice.id} · {loaderLabel(choice.loader)}
                  </option>
                )}
              </For>
            </select>
          </label>
          <div class="mods-instance-target">
            <span class="tag-chip">Minecraft {gameVersion()}</span>
            <span class="tag-chip">{loaderLabel(loader())}</span>
            <span class="mods-target-path">instances/{instanceVersion()}/mods</span>
          </div>
        </div>

        <Show when={loader() === "vanilla"}>
          <div class="inline-error inline-error--warning" role="status">
            <p class="inline-error-summary">
              This installation has no mod loader. Mods placed here will not load — install Fabric,
              Quilt, Forge, or NeoForge for this Minecraft version first, then pick that instance.
            </p>
          </div>
        </Show>

        <Show when={modProgress()}>
          {(progress) => (
            <div class="task-progress" role="status" aria-live="polite">
              <div class="task-progress-head">
                <span>{progress().message || "Downloading mod…"}</span>
                <span>{progress().total > 1 ? `${progress().percent}%` : ""}</span>
              </div>
              <div class="task-progress-track">
                <div
                  class="task-progress-fill"
                  style={{ width: `${Math.max(4, Math.min(100, progress().percent))}%` }}
                />
              </div>
            </div>
          )}
        </Show>

        <div class="mods-tabs" role="tablist" aria-label="Mods views">
          <button
            type="button"
            class="mods-tab"
            classList={{ "mods-tab--active": view() === "browse" }}
            onClick={() => setView("browse")}
          >
            <Search size={14} />
            Browse
          </button>
          <button
            type="button"
            class="mods-tab"
            classList={{ "mods-tab--active": view() === "installed" }}
            onClick={() => setView("installed")}
          >
            <Check size={14} />
            Installed
            <span class="mods-tab-count">{installedMods().length}</span>
          </button>
          <button
            type="button"
            class="mods-tab"
            classList={{ "mods-tab--active": view() === "updates" }}
            onClick={() => {
              setView("updates");
              if (installedMods().length > 0 && !checkingUpdates()) void checkUpdates();
            }}
          >
            <Refresh size={14} />
            Updates
            <Show when={updateCount() > 0}>
              <span class="mods-tab-badge">{updateCount()}</span>
            </Show>
          </button>
        </div>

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

        {/* ---------------------------------------------------------------- */}
        {/* Browse                                                            */}
        {/* ---------------------------------------------------------------- */}
        <Show when={view() === "browse"}>
          <div class="mods-browse">
            <form
              class="mods-searchbar"
              onSubmit={(event) => {
                event.preventDefault();
                void runSearch();
              }}
            >
              <Search size={17} />
              <input
                class="text-input"
                type="search"
                placeholder="Search Modrinth mods…"
                aria-label="Search Modrinth mods"
                value={query()}
                onInput={(event) => setQuery(event.currentTarget.value)}
              />
              <button type="submit" class="btn btn--primary" disabled={loading()}>
                {loading() ? "Searching…" : "Search"}
              </button>
            </form>

            <div class="mods-filter-row">
              <div class="mods-filter-fixed">
                <span>FILTERING BY</span>
                <span class="tag-chip">Minecraft {gameVersion() || "—"}</span>
                <span class="tag-chip">{loaderLabel(loader())}</span>
              </div>

              <label class="mods-select">
                <span>SORT BY</span>
                <select
                  class="select-input"
                  value={sort()}
                  onChange={(event) => {
                    setSort(event.currentTarget.value as (typeof SORTS)[number]);
                    if (searched()) void runSearch();
                  }}
                >
                  <For each={SORTS}>{(name) => <option value={name}>{SORT_LABELS[name]}</option>}</For>
                </select>
              </label>
            </div>

            <div class="mods-categories" role="group" aria-label="Filter by category">
              <For each={CATEGORIES}>
                {(item) => (
                  <button
                    type="button"
                    class="category-chip"
                    classList={{ "category-chip--active": category() === item.id }}
                    onClick={() => chooseCategory(item.id)}
                  >
                    {item.label}
                  </button>
                )}
              </For>
            </div>

            <p class="mods-dependency-note">
              <Check size={13} />
              Required dependencies such as Fabric API are installed automatically and reused when
              already present. Downloads are SHA-1 verified and safety scanned.
            </p>

            <Show when={loading()} fallback={
              <Show
                when={searched()}
                fallback={
                  <div class="mods-empty mods-empty--search">
                    <Search size={30} />
                    <strong>Find your next mod</strong>
                    <span>
                      Search for a name, or pick a category. Results are filtered to Minecraft{" "}
                      {gameVersion()} and {loaderLabel(loader())}.
                    </span>
                  </div>
                }
              >
                <Show
                  when={results().length > 0}
                  fallback={
                    <div class="mods-empty">
                      <strong>No mods matched</strong>
                      <span>Clear the search or change the Minecraft version + loader.</span>
                    </div>
                  }
                >
                  <div class="mod-grid">
                    <For each={results()}>
                      {(hit) => (
                        <ModCard
                          hit={hit}
                          installed={installedIds().has(hit.id)}
                          busy={busyProjects().has(hit.id)}
                          onOpen={() => void openDetail(hit)}
                          onInstall={() => void install(hit)}
                        />
                      )}
                    </For>
                  </div>
                  <Show when={hasMore()}>
                    <div class="mods-load-more">
                      <button
                        type="button"
                        class="btn btn--ghost"
                        disabled={loadingMore()}
                        onClick={() => void runSearch(true)}
                      >
                        {loadingMore() ? "Loading…" : "Load more"}
                      </button>
                    </div>
                  </Show>
                </Show>
              </Show>
            }>
              <div class="mods-empty">
                <span class="spinner" />
                <strong>Searching Modrinth…</strong>
                <span>Finding mods for {gameVersion()} + {loaderLabel(loader())}.</span>
              </div>
            </Show>
          </div>
        </Show>

        {/* ---------------------------------------------------------------- */}
        {/* Installed + updates                                               */}
        {/* ---------------------------------------------------------------- */}
        <Show when={view() !== "browse"}>
          <div class="mods-library">
            <div class="mods-library-head">
              <div class="mods-library-copy">
                <h2>{view() === "updates" ? "Available updates" : "Installed mods"}</h2>
                <span>
                  {installedMods().length} file{installedMods().length === 1 ? "" : "s"}
                  <Show when={dependencyCount() > 0}>
                    {" "}· {dependencyCount()} dependenc{dependencyCount() === 1 ? "y" : "ies"}
                  </Show>
                  <Show when={updateCount() > 0}>
                    {" "}· {updateCount()} update{updateCount() === 1 ? "" : "s"}
                  </Show>
                </span>
              </div>
              <div class="mods-library-actions">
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
                  <Refresh size={14} />
                  {checkingUpdates() ? "Checking…" : "Check updates"}
                </button>
                <button
                  type="button"
                  class="btn btn--small btn--ghost"
                  disabled={scanning()}
                  onClick={() => void runSafetyScan()}
                >
                  {scanning() ? "Scanning…" : "Safety scan"}
                </button>
                <button
                  type="button"
                  class="btn btn--small btn--ghost"
                  onClick={() => void refreshInstalledMods(instanceVersion())}
                >
                  <Refresh size={14} />
                </button>
              </div>
            </div>

            <Show when={view() === "updates" && updateCount() > 0 && !checkingUpdates()}>
              <div class="mods-update-banner">
                <div>
                  <strong>{updateCount()} mod update{updateCount() === 1 ? "" : "s"} ready</strong>
                  <span>Updates replace the old jar and keep the mod enabled or disabled as-is.</span>
                </div>
                <button
                  type="button"
                  class="btn btn--primary btn--small"
                  disabled={updatingAll()}
                  onClick={() => void updateAll()}
                >
                  {updatingAll() ? "Updating…" : "Update all"}
                </button>
              </div>
            </Show>

            <Show
              when={visibleInstalled().length > 0}
              fallback={
                <div class="mods-empty">
                  <Show
                    when={installedMods().length > 0}
                    fallback={
                      <>
                        <strong>No mods installed</strong>
                        <span>Add your first mod from Modrinth. Dependencies come along.</span>
                        <button
                          type="button"
                          class="btn btn--primary btn--small"
                          onClick={() => setView("browse")}
                        >
                          Browse Modrinth
                        </button>
                      </>
                    }
                  >
                    <Show
                      when={installedQuery().trim()}
                      fallback={
                        <>
                          <strong>
                            {view() === "updates" ? "Everything is up to date" : "No installed mods"}
                          </strong>
                          <span>
                            {view() === "updates"
                              ? "No updates were found for this instance."
                              : "This instance's mods folder is empty."}
                          </span>
                        </>
                      }
                    >
                      <strong>No matches</strong>
                      <span>
                        No installed mods match “{installedQuery()}”.{" "}
                        <button
                          type="button"
                          class="link-button"
                          onClick={() => setInstalledQuery("")}
                        >
                          Clear filter
                        </button>
                      </span>
                    </Show>
                  </Show>
                </div>
              }
            >
              <div class="mod-installed-grid">
                <For each={visibleInstalled()}>
                  {(entry) => (
                    <InstalledCard
                      entry={entry}
                      busy={busyProjects().has(entry.project_id ?? "")}
                      onEnable={() => void toggleMod(entry, instanceVersion())}
                      onUpdate={() => void applyUpdate(entry)}
                      onDelete={() => void removeMod(entry, instanceVersion())}
                    />
                  )}
                </For>
              </div>
            </Show>

            <Show when={scanReports().length > 0}>
              <div class="mods-safety-report">
                <div class="mods-section-head">
                  <h2>Safety scan</h2>
                  <button
                    type="button"
                    class="link-button"
                    onClick={() => setScanReports([])}
                  >
                    Close
                  </button>
                </div>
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
                          <For each={report.warnings.slice(0, 5)}>
                            {(finding) => <li>{finding}</li>}
                          </For>
                        </ul>
                      </Show>
                    </div>
                  )}
                </For>
              </div>
            </Show>
          </div>
        </Show>
      </Show>

      <Show when={detailOpen()}>
        <Modal
          title={detailProject()?.title ?? detailHit()?.name ?? "Mod details"}
          subtitle={
            detailProject()?.author
              ? `by ${detailProject()?.author}`
              : detailHit()
                ? `by ${detailHit()?.author}`
                : undefined
          }
          width="720px"
          onClose={closeDetail}
        >
          <div class="mod-detail">
            <div class="mod-detail-hero">
              <Show when={detailProject()?.icon_url ?? detailHit()?.icon_url}>
                {(icon) => <img class="mod-detail-icon" src={icon()} alt="" />}
              </Show>
              <div class="mod-detail-hero-copy">
                <p class="mod-detail-description">
                  {detailProject()?.description ?? detailHit()?.description ?? ""}
                </p>
                <div class="mod-detail-stats">
                  <span>
                    <Download size={13} />
                    {formatDownloads(
                      detailProject()?.downloads ?? detailHit()?.downloads ?? 0,
                    )}{" "}
                    downloads
                  </span>
                  <Show when={detailProject()?.followers}>
                    <span>
                      <User size={13} />
                      {formatDownloads(detailProject()?.followers ?? 0)} followers
                    </span>
                  </Show>
                  <Show when={detailProject()?.license}>
                    <span>{detailProject()?.license}</span>
                  </Show>
                </div>
                <div class="mod-detail-tags">
                  <For each={(detailProject()?.categories ?? detailHit()?.categories ?? []).slice(0, 8)}>
                    {(tag) => <span class="tag-chip">{tag}</span>}
                  </For>
                </div>
              </div>
            </div>

            <Show when={detailError()}>
              <div class="inline-error" role="alert">
                <p class="inline-error-summary">Couldn't load this project from Modrinth.</p>
                <details class="error-details">
                  <summary>Details</summary>
                  <pre>{detailError()}</pre>
                </details>
              </div>
            </Show>

            <Show when={detailLoading()}>
              <div class="mods-empty">
                <span class="spinner" />
                <strong>Loading project…</strong>
              </div>
            </Show>

            <Show when={detailProject()?.body}>
              {(body) => (
                <div class="mod-detail-body">
                  <h3>About</h3>
                  <div class="mod-detail-text">{plainBody(body())}</div>
                </div>
              )}
            </Show>

            <div class="mod-detail-versions">
              <div class="mods-section-head">
                <h2>Versions for {gameVersion()} · {loaderLabel(loader())}</h2>
                <span>{detailVersions().length} available</span>
              </div>
              <Show
                when={detailVersions().length > 0}
                fallback={
                  <p class="mods-hint">
                    No versions match this instance. Change the loader or game version, or pick
                    another instance.
                  </p>
                }
              >
                <div class="mod-version-list">
                  <For each={detailVersions().slice(0, 12)}>
                    {(version) => (
                      <label
                        class="mod-version-row"
                        classList={{ "mod-version-row--active": pickedVersion() === version.id }}
                      >
                        <input
                          type="radio"
                          name="mod-version"
                          value={version.id}
                          checked={pickedVersion() === version.id}
                          onChange={() => setPickedVersion(version.id)}
                        />
                        <span class="mod-version-main">
                          <strong>{version.version_number}</strong>
                          <span class="mod-version-name">{version.name}</span>
                        </span>
                        <span class="mod-version-meta">
                          <span class="tag-chip">{version.version_type}</span>
                          {formatSize(version.file_size)} · {formatDate(version.date_published)}
                          <Show when={version.required.length > 0}>
                            {" "}· {version.required.length} dep
                            {version.required.length === 1 ? "" : "s"}
                          </Show>
                        </span>
                      </label>
                    )}
                  </For>
                </div>
              </Show>
            </div>

            <div class="modal-actions">
              <button
                type="button"
                class="btn btn--ghost"
                onClick={() => {
                  const url = detailProject()?.page_url;
                  if (url) void openExternal(url);
                }}
              >
                View on Modrinth
                <ExternalLink size={13} />
              </button>
              <button
                type="button"
                class="btn btn--ghost"
                onClick={closeDetail}
              >
                Close
              </button>
              <button
                type="button"
                class="btn btn--primary"
                disabled={
                  detailLoading() ||
                  (detailHit() ? busyProjects().has(detailHit()!.id) : false) ||
                  detailVersions().length === 0
                }
                onClick={() => {
                  const hit = detailHit();
                  if (hit) void install(hit, pickedVersion() || null);
                }}
              >
                <Plus size={14} />
                {pickedVersion()
                  ? "Install selected version"
                  : `Install latest for ${loaderLabel(loader())}`}
              </button>
            </div>
          </div>
        </Modal>
      </Show>
    </div>
  );
}

function ModCard(props: {
  hit: ModHit;
  installed: boolean;
  busy: boolean;
  onOpen: () => void;
  onInstall: () => void;
}) {
  return (
    <article
      class="mod-card"
      classList={{ "mod-card--installed": props.installed }}
      onClick={props.onOpen}
    >
      <div class="mod-card-icon-wrap">
        <Show
          when={props.hit.icon_url}
          fallback={
            <div class="mod-card-icon mod-card-icon--fallback">
              {props.hit.name.slice(0, 1).toUpperCase()}
            </div>
          }
        >
          {(icon) => (
            <img class="mod-card-icon" src={icon()} alt="" loading="lazy" decoding="async" />
          )}
        </Show>
        <Show when={props.installed}>
          <span class="mod-card-installed" title="Installed in this instance">
            <Check size={11} />
          </span>
        </Show>
      </div>
      <div class="mod-card-body">
        <div class="mod-card-head">
          <h3>
            <button
              type="button"
              class="mod-card-title"
              onClick={(event) => {
                event.stopPropagation();
                props.onOpen();
              }}
            >
              {props.hit.name}
            </button>
          </h3>
          <span class="mod-card-downloads">
            <Download size={11} />
            {formatDownloads(props.hit.downloads)}
          </span>
        </div>
        <p class="mod-card-author">by {props.hit.author}</p>
        <p class="mod-card-desc">{props.hit.description}</p>
        <div class="mod-card-foot">
          <div class="mod-card-tags">
            <For each={props.hit.categories.slice(0, 3)}>
              {(tag) => <span class="tag-chip">{tag}</span>}
            </For>
          </div>
          <button
            type="button"
            class="btn btn--small"
            classList={{ "btn--ghost": props.installed }}
            disabled={props.busy}
            onClick={(event) => {
              event.stopPropagation();
              props.onInstall();
            }}
          >
            {props.busy ? "Installing…" : props.installed ? "Reinstall" : "Install"}
          </button>
        </div>
      </div>
    </article>
  );
}

function InstalledCard(props: {
  entry: ModEntry;
  busy: boolean;
  onEnable: () => void;
  onUpdate: () => void;
  onDelete: () => void;
}) {
  return (
    <article class="mod-installed-card" classList={{ "mod-installed-card--disabled": !props.entry.enabled }}>
      <Show
        when={props.entry.icon_url}
        fallback={
          <div class="mod-installed-icon mod-installed-icon--fallback">
            {(props.entry.title || props.entry.name).slice(0, 1).toUpperCase()}
          </div>
        }
      >
        {(icon) => (
          <img
            class="mod-installed-icon"
            src={icon()}
            alt=""
            loading="lazy"
            decoding="async"
          />
        )}
      </Show>
      <div class="mod-installed-body">
        <div class="mod-installed-head">
          <strong>{props.entry.title || props.entry.name}</strong>
          <Show when={props.entry.update_available}>
            <span class="mod-update-badge">Update</span>
          </Show>
          <Show when={props.entry.installed_as_dependency}>
            <span class="tag-chip tag-chip--muted">Dependency</span>
          </Show>
        </div>
        <span class="mod-installed-meta">
          <Show when={props.entry.version_number}>v{props.entry.version_number} · </Show>
          {formatSize(props.entry.size)} · {props.entry.enabled ? "enabled" : "disabled"}
          <Show when={props.entry.source === "modrinth"}> · Modrinth</Show>
          <Show when={!props.entry.source || props.entry.source === "local"}> · local</Show>
        </span>
        <Show when={props.entry.description}>
          {(description) => <p class="mod-installed-desc">{description()}</p>}
        </Show>
      </div>
      <div class="mod-installed-actions">
        <Show when={props.entry.update_available && props.entry.project_id}>
          <button type="button" class="btn btn--small" disabled={props.busy} onClick={props.onUpdate}>
            {props.busy ? "…" : "Update"}
          </button>
        </Show>
        <button type="button" class="btn btn--small btn--ghost" onClick={props.onEnable}>
          {props.entry.enabled ? "Disable" : "Enable"}
        </button>
        <button
          type="button"
          class="icon-btn icon-btn--danger"
          aria-label={`Delete ${props.entry.title || props.entry.name}`}
          onClick={props.onDelete}
        >
          <Trash size={14} />
        </button>
      </div>
    </article>
  );
}

export default ModsTab;
