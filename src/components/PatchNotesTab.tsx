import { createSignal, For, onMount, Show } from "solid-js";
import { invoke } from "@tauri-apps/api/core";
import { openExternal } from "../store";
import type { PatchNote } from "../types";
import { ExternalLink } from "./Icons";

function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function kindLabel(kind: string) {
  switch (kind) {
    case "snapshot":
      return "Snapshot";
    case "old_beta":
      return "Beta";
    case "old_alpha":
      return "Alpha";
    default:
      return "Release";
  }
}

function PatchNotesTab() {
  const [notes, setNotes] = createSignal<PatchNote[]>([]);
  const [loading, setLoading] = createSignal(true);
  const [error, setError] = createSignal("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      // Fetched from Mojang's launcher content feed, with a real on-disk
      // snapshot used when offline. Nothing here is invented.
      const result = await invoke<PatchNote[]>("fetch_patch_notes");
      setNotes(result.slice(0, 20));
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }

  onMount(() => {
    void load();
  });

  return (
    <div class="page">
      <div class="page-header">
        <div>
          <div class="page-eyebrow">JAVA EDITION</div>
          <h1 class="page-title">Patch Notes</h1>
          <p class="page-subtitle">The latest notes from Mojang, newest first.</p>
        </div>
        <button
          type="button"
          class="btn btn--ghost"
          onClick={() => openExternal("https://www.minecraft.net/en-us/news")}
        >
          Official news
          <ExternalLink size={15} />
        </button>
      </div>

      <Show
        when={!loading()}
        fallback={
          <div class="empty-state">
            <div class="empty-state-title">Loading patch notes…</div>
            <p class="empty-state-text">Checking Mojang's feed.</p>
          </div>
        }
      >
        <Show
          when={!error()}
          fallback={
            <div class="empty-state">
              <div class="empty-state-title">Patch notes are unavailable</div>
              <p class="empty-state-text">{error()}</p>
              <button type="button" class="btn btn--ghost" onClick={() => void load()}>
                Try again
              </button>
            </div>
          }
        >
          <Show
            when={notes().length > 0}
            fallback={
              <div class="empty-state">
                <div class="empty-state-title">No patch notes published yet</div>
                <p class="empty-state-text">
                  Mojang's feed did not return any Java Edition entries.
                </p>
              </div>
            }
          >
            <div class="patch-list">
              <For each={notes()}>
                {(note) => (
                  <article class="patch-card">
                    <div class="patch-card-head">
                      <div
                        class="patch-version-chip"
                        title={note.version || note.title}
                      >
                        {note.version || note.title}
                      </div>
                      <div class="patch-heading">
                        <h2>{note.title}</h2>
                        <span>
                          {kindLabel(note.type)}
                          {formatDate(note.date) ? ` · ${formatDate(note.date)}` : ""}
                        </span>
                      </div>
                    </div>
                    <p class="patch-summary">{note.shortText}</p>
                    <button
                      type="button"
                      class="link-button"
                      onClick={() => openExternal(note.url)}
                    >
                      Read more on minecraft.net
                      <ExternalLink size={13} />
                    </button>
                  </article>
                )}
              </For>
            </div>
          </Show>
        </Show>
      </Show>
    </div>
  );
}

export default PatchNotesTab;
