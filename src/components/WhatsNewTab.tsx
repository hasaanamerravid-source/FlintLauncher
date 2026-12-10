import { APP_VERSION, GITHUB_URL, openExternal } from "../store";
import UpdateButton from "./UpdateButton";
import { ExternalLink } from "./Icons";
import logo from "../assets/logo.png";

const CHANGES = [
  {
    title: "A real player, not a floating texture",
    text: "The Skins page now draws a complete 2D front view of your character — head, body, arms and legs — with the hat and jacket layers composited on top. Account rows, the sidebar and Settings show a clean cropped player head instead of the raw skin file.",
  },
  {
    title: "Calmer account setup",
    text: "Adding an account no longer stacks three forms at once. Pick Offline, Ely.by or Microsoft first, then only that sign-in form appears, with one-tap way back. The account list, active checkmark and delete confirmation stay where they were.",
  },
  {
    title: "Progress you can see",
    text: "Game installs already had byte progress; mod installs and updates now show a small task bar with the current file and percentage, and launcher self-updates show a download bar before the restart.",
  },
  {
    title: "Terminal overhaul",
    text: "The console is now a proper terminal: search, level and source filters, line tags, warning/error colouring, match highlighting, and a No noise switch that hides Log4j and XML config chatter by default. The per-launch Log4j banner is gone entirely.",
  },
  {
    title: "More ways to make it yours",
    text: "New Appearance controls add wallpaper dimming, wallpaper blur, and a compact density mode, alongside the existing accent colour, motion, slideshow and wallpaper picker.",
  },
  {
    title: "Skin geometry fixed",
    text: "The old preview placed body parts on the wrong coordinates. The new renderer lays out limbs from the real 16 × 32 front-view model, supports classic and slim arms, and detects legacy 64 × 32 skins so their mirrored limbs are used correctly.",
  },
  {
    title: "Smaller design fixes",
    text: "Account avatars are consistent everywhere, the wallpaper art no longer clips at the edges when a filter is applied, and install/update indicators share one visual language.",
  },
  {
    title: "Everything from 1.1.7 stays",
    text: "Modrinth-style mod browsing, dependency installs, update-all, the STOP button, six original wallpapers, verified downloads, per-version instances and signed self-updates are all unchanged.",
  },
  {
    title: "Version 1.1.8",
    text: "A design and polish release focused on skins, account setup, progress and the terminal.",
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
