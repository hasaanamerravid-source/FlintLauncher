import { createSignal, Show } from "solid-js";
import { open } from "@tauri-apps/plugin-dialog";
import {
  accountKind,
  elybyRefreshSkin,
  microsoftRefreshProfile,
  microsoftRefreshSkin,
  microsoftUploadSkin,
  openExternal,
  profile,
  setAccountMenuOpen,
  setError,
  showToast,
} from "../store";
import { Check, ExternalLink, Refresh, User } from "./Icons";
import SkinPreview from "./SkinPreview";
import steve from "../assets/images/steve.png";

function SkinsTab() {
  const [variant, setVariant] = createSignal<"classic" | "slim">("classic");
  const [busy, setBusy] = createSignal(false);

  const kind = () => accountKind(profile());
  const skinSrc = () => {
    const active = profile();
    if (!active) return steve;
    if (active.skin_url) return active.skin_url;
    if (active.avatar) return active.avatar;
    if (kind() === "Ely.by") return `https://skinsystem.ely.by/skins/${active.name}.png`;
    return steve;
  };
  const profileVariant = () =>
    profile()?.skin_variant === "slim" ? "slim" : profile()?.skin_variant === "classic" ? "classic" : "Classic";

  async function uploadMicrosoftSkin() {
    const active = profile();
    if (!active || kind() !== "Microsoft") return;
    setBusy(true);
    try {
      const selected = await open({
        multiple: false,
        directory: false,
        title: "Choose a PNG skin",
        filters: [{ name: "PNG skin", extensions: ["png"] }],
      });
      if (typeof selected === "string" && selected) {
        await microsoftUploadSkin({
          profileId: active.id,
          path: selected,
          variant: variant(),
        });
      }
    } catch (e) {
      setError(String(e));
      showToast(String(e), "error");
    } finally {
      setBusy(false);
    }
  }

  async function refreshSkin() {
    const active = profile();
    if (!active) return;
    setBusy(true);
    try {
      if (kind() === "Microsoft") {
        await microsoftRefreshProfile(active.id);
        await microsoftRefreshSkin(active.id);
      } else if (kind() === "Ely.by") {
        await elybyRefreshSkin(active.id);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div class="page">
      <div class="page-header">
        <div>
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
            <SkinPreview
              src={skinSrc()}
              alt={profile()?.name ? `${profile()?.name} skin` : "Steve"}
              slim={profileVariant() === "slim"}
            />
          </div>
          <div class="skin-preview-meta">
            <h2>{profile()?.name ?? "No account selected"}</h2>
            <p>
              {kind()} · {profileVariant()}
            </p>
          </div>
        </div>

        <div class="skin-details">
          <div class="info-card">
            <h3>Account type</h3>
            <dl class="detail-list">
              <div>
                <dt>Username</dt>
                <dd>{profile()?.name ?? "None"}</dd>
              </div>
              <div>
                <dt>Account type</dt>
                <dd>{kind()}</dd>
              </div>
              <div>
                <dt>Player UUID</dt>
                <dd>
                  <code>{profile()?.uuid ?? "Add an account to generate a UUID"}</code>
                </dd>
              </div>
              <Show when={profile()?.skin_url}>
                <div>
                  <dt>Skin source</dt>
                  <dd>
                    <code>{profile()?.skin_url}</code>
                  </dd>
                </div>
              </Show>
            </dl>
          </div>

          <Show when={profile()?.cape_url}>
            {(cape) => (
              <div class="info-card cape-preview">
                <h3>Cape</h3>
                <img class="cape-texture" src={cape()} alt="Current cape" />
              </div>
            )}
          </Show>

          <Show when={kind() === "Offline"}>
            <div class="info-card">
              <h3>Offline account</h3>
              <p>
                Offline accounts launch with the default skin. Add an Ely.by or Microsoft account for
                a custom skin in-game.
              </p>
            </div>
          </Show>

          <Show when={kind() === "Ely.by"}>
            <div class="info-card">
              <h3>Ely.by skin</h3>
              <p>
                Your skin, cape and model come from Ely.by. Upload or change your skin in the Ely.by
                skin manager, then refresh.
              </p>
              <div class="modal-actions">
                <button
                  type="button"
                  class="btn btn--small"
                  disabled={busy()}
                  onClick={() => void refreshSkin()}
                >
                  <Refresh size={14} />
                  Refresh skin
                </button>
                <button
                  type="button"
                  class="btn btn--small btn--ghost"
                  onClick={() => void openExternal("https://ely.by/skins")}
                >
                  Open Ely.by skins
                  <ExternalLink size={13} />
                </button>
              </div>
            </div>
          </Show>

          <Show when={kind() === "Microsoft"}>
            <div class="info-card">
              <h3>Microsoft skin</h3>
              <p>Upload a 64×64 PNG skin, classic or slim model. Or change it on minecraft.net.</p>
              <label class="field-label" for="skin-variant">
                MODEL
              </label>
              <select
                id="skin-variant"
                class="select-input"
                value={variant()}
                onChange={(event) =>
                  setVariant(event.currentTarget.value === "slim" ? "slim" : "classic")
                }
              >
                <option value="classic">Classic</option>
                <option value="slim">Slim</option>
              </select>
              <div class="modal-actions">
                <button
                  type="button"
                  class="btn btn--small"
                  disabled={busy()}
                  onClick={() => void uploadMicrosoftSkin()}
                >
                  <Check size={14} />
                  Upload PNG skin
                </button>
                <button
                  type="button"
                  class="btn btn--small btn--ghost"
                  disabled={busy()}
                  onClick={() => void refreshSkin()}
                >
                  <Refresh size={14} />
                  Refresh
                </button>
                <button
                  type="button"
                  class="btn btn--small btn--ghost"
                  onClick={() =>
                    void openExternal("https://www.minecraft.net/en-us/msaprofile/mygames/editskin")
                  }
                >
                  minecraft.net
                  <ExternalLink size={13} />
                </button>
              </div>
            </div>
          </Show>

          <Show when={!profile()}>
            <div class="callout">
              <span>Add an offline, Ely.by, or Microsoft account to get started.</span>
              <button type="button" class="link-button" onClick={() => setAccountMenuOpen(true)}>
                Manage accounts
              </button>
            </div>
          </Show>
        </div>
      </div>
    </div>
  );
}

export default SkinsTab;
