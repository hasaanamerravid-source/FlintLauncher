import { APP_VERSION, GITHUB_URL, openExternal } from "../store";
import UpdateButton from "./UpdateButton";
import { ExternalLink } from "./Icons";
import logo from "../assets/logo.png";

const CHANGES = [
  {
    title: "Redesigned interface",
    text: "A new hand-written design system: a calm high-contrast dark shell with stronger type hierarchy and consistent buttons, inputs, cards, tabs, dialogs, toggles, download and console surfaces. Your accent color now drives primary actions, active tabs, focus rings and progress.",
  },
  {
    title: "Ely.by actually works",
    text: "Ely.by returns skin and cape URLs over http://, which the launcher blocked; they are upgraded to HTTPS now. Players without a skin no longer get a broken image, 2FA and password errors explain the fix, and an expired session is caught before launch instead of failing in-game.",
  },
  {
    title: "Faster startup",
    text: "Java detection and memory lookup are deferred to idle time and cached in Rust; slow process spawns and folder scans no longer block other startup work. Pages you have not opened are loaded on demand.",
  },
  {
    title: "Safer launches",
    text: "Fast double-clicks can no longer start two launches, requested RAM is clamped to what the computer has, and a full disk no longer leaves a broken partial download behind.",
  },
  {
    title: "Guided Microsoft setup",
    text: "Settings explains how to register the Azure app step by step, and an obviously malformed client ID is rejected with a message that says what a valid one looks like.",
  },
  {
    title: "Remembers your version",
    text: "The last selected Minecraft version is restored after a restart or crash.",
  },
  {
    title: "Official Deep Freeze wallpapers",
    text: "The ten added backgrounds are official Mojang artwork for the Deep Freeze update. Still 26 sharp backgrounds; optional slideshow included.",
  },
  {
    title: "Accounts + skins",
    text: "Offline, Ely.by and Microsoft accounts, classic/slim skin rendering, cape display, skin upload for Microsoft and per-account switching.",
  },
  {
    title: "Per-version instances",
    text: "Every installed version keeps its own mods, worlds, config, resource packs, shader packs, screenshots and logs. Versions, libraries and assets stay shared.",
  },
  {
    title: "Better mods + versions",
    text: "Modrinth-only mods with SHA-1 verification, dependencies, updates and conservative safety scans. Incomplete installs are listed and repairable in place with correct loader labels.",
  },
];

function WhatsNewTab() {
  return (
    <div class="page">
      <div class="page-header">
        <div>
          <div class="page-eyebrow">LAUNCHER</div>
          <h1 class="page-title">What’s New</h1>
          <p class="page-subtitle">Release notes for the launcher you’re using.</p>
        </div>
        <UpdateButton />
      </div>

      <div class="whatsnew-hero">
        <img class="whatsnew-icon" src={logo} alt="" />
        <div class="whatsnew-hero-copy">
          <span class="whatsnew-eyebrow">FLINTLAUNCHER · RELEASE NOTES</span>
          <h2>Version {APP_VERSION}</h2>
          <p>
            A focused Java Edition launcher with offline + online accounts, Ely.by + Microsoft skins,
            per-version instances, verified mods, explicit downloads, and signed updates.
          </p>
        </div>
      </div>

      <div class="whatsnew-list">
        {CHANGES.map((change, index) => (
          <article class="whatsnew-item">
            <span class="whatsnew-number">{String(index + 1).padStart(2, "0")}</span>
            <div>
              <h3>{change.title}</h3>
              <p>{change.text}</p>
            </div>
          </article>
        ))}
      </div>

      <div class="callout">
        <span>
          Find the source, report issues, and download builds on GitHub. FlintLauncher is an
          unofficial fan project, not affiliated with Mojang Studios or Microsoft.
        </span>
        <button type="button" class="link-button" onClick={() => openExternal(GITHUB_URL)}>
          Open GitHub
          <ExternalLink size={13} />
        </button>
      </div>
    </div>
  );
}

export default WhatsNewTab;
