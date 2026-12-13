import { APP_VERSION, GITHUB_URL, openExternal } from "../store";
import UpdateButton from "./UpdateButton";
import { ExternalLink } from "./Icons";
import logo from "../assets/logo.png";

const CHANGES = [
  {
    title: "Eleven more official wallpapers",
    text: "Trails & Tales, Nether Update, Caves & Cliffs, The Wild Update, Mounts of Mayhem, Bundles of Bravery, Chase the Skies Sunset, Tricky Trials, Mining in the Sunset, Pale Garden, and Wilderness Bound join the gallery. That is 37 sharp Play-page backgrounds, all official Mojang artwork; the six hand-drawn Flint scenes are gone.",
  },
  {
    title: "Find a wallpaper in seconds",
    text: "The Appearance picker now has a search field, a live “N of M” count, and a clear empty state, so a 37-image gallery stays easy to browse.",
  },
  {
    title: "A fresh background every launch",
    text: "Turn on “Random wallpaper on startup” and the launcher picks a different background each time it opens. The slideshow option is still there for rotating while the launcher runs.",
  },
  {
    title: "Chunky sliders are back",
    text: "The memory and wallpaper sliders return to the beveled square Minecraft-style track and thumb. The RAM slider's accent fill is also visible again instead of sitting under the native track.",
  },
  {
    title: "Uninstall on your terms",
    text: "Removing a version can now also delete its instance data (worlds, mods, configs, screenshots, logs) with one explicit switch. It stays off by default, so a reinstall keeps your worlds.",
  },
  {
    title: "Hardened where it matters",
    text: "Account and config files are private to your user on Unix. File names, asset hashes and inherited version ids from remote metadata are validated before touching disk. Mod scans cap per-entry reads against zip bombs, staging names are sanitized, and external links are limited to http(s) and mailto.",
  },
  {
    title: "Small fixes",
    text: "A transient accounts-file read error no longer clears the account list, the delete-account toast names the right account type, and a sign-in error containing non-ASCII text can no longer panic the launcher.",
  },
  {
    title: "Version 1.1.9",
    text: "A wallpaper, polish, and hardening release.",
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
