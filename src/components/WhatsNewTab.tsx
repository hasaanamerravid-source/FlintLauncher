import { APP_VERSION, GITHUB_URL, openExternal } from "../store";
import UpdateButton from "./UpdateButton";
import { ExternalLink } from "./Icons";
import logo from "../assets/logo.png";

const CHANGES = [
  {
    title: "Mods tab",
    text: "Search Modrinth (or CurseForge with a free API key) filtered to your Minecraft version and loader, install with required dependencies, and enable, disable, or delete installed mods. Add a CurseForge key in Settings → Mods.",
  },
  {
    title: "Real Minecraft content",
    text: "Patch Notes and news load from Mojang's launcher feed, newest first, cached for offline use, with an honest empty state. Nothing is invented, and the Realms tab is gone.",
  },
  {
    title: "Your offline identity is correct",
    text: "Offline UUIDs match vanilla (MD5 of OfflinePlayer:<name>), existing accounts are repaired, and a corrupt accounts file is backed up instead of overwritten.",
  },
  {
    title: "Partial installs can't hide",
    text: "Native extraction uses a marker and staging, a half-written jar or folder isn't treated as installed, downloads keep counting progress, HTTP 416 resumes no longer fail, and one bad log line can't kill capture. Verify / Repair re-downloads a broken version.",
  },
  {
    title: "Steadier Java discovery",
    text: "Java is found via JAVA_HOME, PATH, macOS java_home, and common install folders. Log4Shell copy is honest about which versions each flag actually protects.",
  },
  {
    title: "Calmer, less-clipped UI",
    text: "No Realms placeholder, no invented patch notes, on-theme scrollbars, clear keyboard focus, wrapped long text, reduced-motion support, and a smaller minimum window.",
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
            A focused Java Edition launcher with offline accounts, explicit downloads, and signed
            updates.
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
