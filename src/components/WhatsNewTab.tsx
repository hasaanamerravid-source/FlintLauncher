import { APP_VERSION, GITHUB_URL, openExternal } from "../store";
import UpdateButton from "./UpdateButton";
import { ExternalLink } from "./Icons";
import grassIcon from "../assets/images/icon-grass.png";

const CHANGES = [
  {
    title: "The official launcher look",
    text: "A Java Edition page with the game sidebar, hero art, version selector, green PLAY button, news cards, and matching dark palette.",
  },
  {
    title: "Nothing downloads by itself",
    text: "Opening the launcher only scans local files. Installing a version requires an explicit confirmation and shows progress while it runs.",
  },
  {
    title: "Offline accounts that stay local",
    text: "Create, switch, and delete profiles without Microsoft or Mojang sign-in. Profiles are stored on this computer.",
  },
  {
    title: "PLAY now actually plays",
    text: "The launcher starts Minecraft with the correct classpath, arguments, assets, and offline identity instead of only printing a command.",
  },
  {
    title: "Built-in self-update",
    text: "Check for a newer launcher build from Settings or this page. Releases are published on GitHub.",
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
        <img class="whatsnew-icon" src={grassIcon} alt="" />
        <div class="whatsnew-hero-copy">
          <span class="whatsnew-eyebrow">MINECRAFT LAUNCHER · OFFLINE EDITION</span>
          <h2>Version {APP_VERSION}</h2>
          <p>
            A faithful Java Edition launcher front end with honest downloads, local profiles, and a
            working game launch path.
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
          Find the source, report issues, and download builds on GitHub. Minecraft is a trademark of
          Mojang Synergies AB; this is an unofficial fan project.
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
