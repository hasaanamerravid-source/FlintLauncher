import { openExternal } from "../store";
import { ExternalLink, Info } from "./Icons";
import realmsArt from "../assets/images/news-chase.jpg";

function RealmsTab() {
  return (
    <div class="page">
      <div class="page-header">
        <div>
          <div class="page-eyebrow">JAVA EDITION</div>
          <h1 class="page-title">Realms</h1>
          <p class="page-subtitle">A private world that stays online, even when you log off.</p>
        </div>
      </div>

      <div class="realms-banner">
        <img class="realms-banner-art" src={realmsArt} alt="" />
        <div class="realms-banner-shade" />
        <div class="realms-banner-copy">
          <span class="realms-eyebrow">REALMS: JAVA EDITION</span>
          <h2>Your world, online with friends.</h2>
          <p>
            Keep one shared world running around the clock. Invite friends, play from any computer,
            and pick up exactly where you left off.
          </p>
          <button
            type="button"
            class="btn btn--primary"
            onClick={() => openExternal("https://www.minecraft.net/en-us/realms-for-java")}
          >
            Learn about Realms
            <ExternalLink size={15} />
          </button>
        </div>
      </div>

      <div class="feature-grid">
        <div class="info-card">
          <h3>Always online</h3>
          <p>Your Realm stays up when you close the game, so friends can keep playing.</p>
        </div>
        <div class="info-card">
          <h3>Invite friends</h3>
          <p>Share a private invite link with up to ten friends — no server setup required.</p>
        </div>
        <div class="info-card">
          <h3>Any device</h3>
          <p>Play your Realm from Windows, macOS, or Linux with the Java Edition launcher.</p>
        </div>
      </div>

      <div class="callout">
        <Info size={18} />
        <span>
          Realms requires a Microsoft account and an internet connection. This launcher works
          offline and cannot connect to Realms; use the official launcher for Realms features.
        </span>
      </div>
    </div>
  );
}

export default RealmsTab;
