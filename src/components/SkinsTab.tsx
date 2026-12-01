import { profile, setAccountMenuOpen } from "../store";
import { User } from "./Icons";
import steve from "../assets/images/steve.png";

function SkinsTab() {
  return (
    <div class="page">
      <div class="page-header">
        <div>
          <div class="page-eyebrow">JAVA EDITION</div>
          <h1 class="page-title">Skins</h1>
          <p class="page-subtitle">The look your character wears in every world.</p>
        </div>
        <button type="button" class="btn btn--ghost" onClick={() => setAccountMenuOpen(true)}>
          <User size={16} />
          Manage accounts
        </button>
      </div>

      <div class="skins-grid">
        <div class="skin-preview-card">
          <div class="skin-preview-stage">
            <div class="skin-preview-glow" />
            <img class="skin-preview-face" src={steve} alt="Default Steve skin" />
          </div>
          <div class="skin-preview-meta">
            <h2>{profile()?.name ?? "No account selected"}</h2>
            <p>Classic model · Default skin</p>
          </div>
        </div>

        <div class="skin-details">
          <div class="info-card">
            <h3>Offline skin</h3>
            <p>
              Offline accounts use the default Steve skin. Custom skin uploads and skin libraries
              are tied to a Microsoft account, so they aren’t available in this offline launcher.
            </p>
          </div>
          <div class="info-card">
            <h3>Profile</h3>
            <dl class="detail-list">
              <div>
                <dt>Username</dt>
                <dd>{profile()?.name ?? "None"}</dd>
              </div>
              <div>
                <dt>Account type</dt>
                <dd>Offline</dd>
              </div>
              <div>
                <dt>Player UUID</dt>
                <dd>
                  <code>{profile()?.uuid ?? "Create an offline account to generate a UUID"}</code>
                </dd>
              </div>
            </dl>
          </div>
        </div>
      </div>

      <div class="callout">
        <span>
          Playing with a custom skin on a server may require that server to be in offline mode. The
          single-player game always uses the local skin shown here.
        </span>
      </div>
    </div>
  );
}

export default SkinsTab;
