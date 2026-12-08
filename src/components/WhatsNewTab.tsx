import { APP_VERSION, GITHUB_URL, openExternal } from "../store";
import UpdateButton from "./UpdateButton";
import { ExternalLink } from "./Icons";
import logo from "../assets/logo.png";

const CHANGES = [
  {
    title: "Ely.by accounts + skins",
    text: "Sign in with Ely.by (username/email + password, optional 2FA), pick up your skin, cape and classic/slim model, refresh from Ely.by, and launch with authlib-injector. Passwords are never saved.",
  },
  {
    title: "Microsoft accounts",
    text: "Device-code Microsoft sign-in with Xbox Live + XSTS + Minecraft services, session refresh, profile skin display, PNG skin upload (classic/slim), and account removal. Requires an Azure app client ID.",
  },
  {
    title: "Skin system",
    text: "Real skin rendering, current skin/source, model shown, Ely.by + Microsoft actions, offline honesty. No placeholder claims.",
  },
  {
    title: "Separate per-version instances",
    text: "Every installed version gets its own mods, worlds, config, resource packs, shader packs, screenshots and logs. Versions, libraries and assets stay shared.",
  },
  {
    title: "Better mod library",
    text: "Modrinth-only, verified SHA-1, required dependencies, no duplicate project versions, enable/disable/delete, filters, sorting, update checks, updates, per-project progress, and conservative safety scanning. CurseForge API + key removed.",
  },
  {
    title: "Cheat + malware protections",
    text: "Shell-free process spawning, path validation, archive safety checks, known cheat-client blocking, malware-style marker scans, duplicate-mod protection, concurrent-install counter protection, and honest limits. Not an antivirus.",
  },
  {
    title: "Better version management",
    text: "Incomplete installs are listed and repairable, loader repair re-runs in place without deleting first, verified cached files are reused, loader labels are correct, per-instance folders are openable.",
  },
  {
    title: "Cleaner UI",
    text: "News cards removed, Buy as Gift removed, dead/fake buttons removed, placeholder copy removed, page copy/select/drag + browser shortcuts locked, style kept intact.",
  },
  {
    title: "More wallpapers + slideshow",
    text: "Ten new original backgrounds; choose any wallpaper; optional slideshow rotates through every available wallpaper.",
  },
  {
    title: "Reliable downloads",
    text: "Asset progress counts real completed bytes + files, failed attempts do not inflate, retries are not double counted, Log4j + loader caches are verified, totals are saturating.",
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
