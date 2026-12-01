import { APP_VERSION, GITHUB_URL, openExternal } from "../store";
import UpdateButton from "./UpdateButton";
import { ExternalLink } from "./Icons";
import logo from "../assets/logo.png";

const CHANGES = [
  {
    title: "Installs now finish",
    text: "Mojang's version metadata is parsed the way it is actually published, including the client download that has no path field. Downloads are written to a temporary file first, so a dropped connection cannot leave a half-written jar behind.",
  },
  {
    title: "Only Java Edition",
    text: "The sidebar lists the one game this launcher supports. The placeholder Bedrock, Dungeons, and Legends entries are gone.",
  },
  {
    title: "Native libraries are handled correctly",
    text: "Modern Minecraft versions ship their native libraries as separate downloads. FlintLauncher selects the right ones for your operating system and CPU, unpacks them into the version folder, and starts Java with them in place.",
  },
  {
    title: "A proper launcher identity",
    text: "New FlintLauncher name, app icon, window title, and installer metadata across Windows, macOS, and Linux.",
  },
  {
    title: "Offline profiles and signed updates",
    text: "Accounts stay on this computer. The update button reads signed builds from GitHub Releases and restarts into the new version when it is installed.",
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
