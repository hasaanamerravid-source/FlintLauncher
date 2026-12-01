import { openExternal } from "../store";
import { ExternalLink } from "./Icons";

interface PatchNote {
  version: string;
  title: string;
  kind: string;
  items: string[];
}

const PATCH_NOTES: PatchNote[] = [
  {
    version: "26.3",
    title: "Chase the Skies",
    kind: "Release",
    items: [
      "Happy ghasts, dried ghasts, and harnesses make their debut.",
      "The locator bar helps you find friends in the world.",
      "New sky-themed blocks, sounds, and quality-of-life changes.",
      "Bug fixes and stability improvements across the game.",
    ],
  },
  {
    version: "26.4 Pre-2",
    title: "Next drop snapshot",
    kind: "Snapshot",
    items: [
      "Work-in-progress features for the next game drop.",
      "Fixes for crashes and issues reported in earlier snapshots.",
      "Snapshots can break worlds — make a backup before playing.",
      "Features are subject to change before release.",
    ],
  },
];

function PatchNotesTab() {
  return (
    <div class="page">
      <div class="page-header">
        <div>
          <div class="page-eyebrow">JAVA EDITION</div>
          <h1 class="page-title">Patch Notes</h1>
          <p class="page-subtitle">What changed in recent Minecraft releases.</p>
        </div>
        <button
          type="button"
          class="btn btn--ghost"
          onClick={() => openExternal("https://www.minecraft.net/en-us/articles")}
        >
          Official notes
          <ExternalLink size={15} />
        </button>
      </div>

      <div class="patch-list">
        {PATCH_NOTES.map((note) => (
          <article class="patch-card">
            <div class="patch-card-head">
              <div class="patch-version-chip">{note.version}</div>
              <div class="patch-heading">
                <h2>{note.title}</h2>
                <span>{note.kind}</span>
              </div>
            </div>
            <ul class="patch-items">
              {note.items.map((item) => (
                <li>{item}</li>
              ))}
            </ul>
            <button
              type="button"
              class="link-button"
              onClick={() => openExternal("https://www.minecraft.net/en-us/articles")}
            >
              Read the full patch notes on minecraft.net
              <ExternalLink size={13} />
            </button>
          </article>
        ))}
      </div>
    </div>
  );
}

export default PatchNotesTab;
