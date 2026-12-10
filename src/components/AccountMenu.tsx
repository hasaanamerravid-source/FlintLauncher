import { createEffect, createSignal, For, onCleanup, Show } from "solid-js";
import {
  accountKind,
  addElybyAccount,
  addOfflineAccount,
  deleteProfile,
  error,
  microsoftClientId,
  microsoftLoginComplete,
  microsoftLoginStart,
  openExternal,
  profile,
  profiles,
  setActiveProfile,
  setCurrentTab,
  updateMicrosoftClientId,
} from "../store";
import type { Profile } from "../types";
import { ArrowRight, Check, Close, Plus, Trash, User } from "./Icons";
import Modal, { beginDialog, endDialog, FOCUSABLE, isTopDialog } from "./Modal";
import { SkinHead } from "./SkinPreview";

interface AccountMenuProps {
  open: boolean;
  onClose: () => void;
}

function AccountMenu(props: AccountMenuProps) {
  // Offline
  const [name, setName] = createSignal("");
  const [validation, setValidation] = createSignal("");
  // Ely.by
  const [elyUsername, setElyUsername] = createSignal("");
  const [elyPassword, setElyPassword] = createSignal("");
  const [elyTotp, setElyTotp] = createSignal("");
  const [elyBusy, setElyBusy] = createSignal(false);
  const [elyError, setElyError] = createSignal("");
  // Microsoft
  const [microsoftBusy, setMicrosoftBusy] = createSignal(false);
  const [microsoftCancelled, setMicrosoftCancelled] = createSignal(false);
  const [microsoftError, setMicrosoftError] = createSignal("");
  const [microsoftUserCode, setMicrosoftUserCode] = createSignal("");
  const [microsoftVerificationUri, setMicrosoftVerificationUri] = createSignal("");
  const [microsoftMessage, setMicrosoftMessage] = createSignal("");
  const [clientIdInput, setClientIdInput] = createSignal(microsoftClientId());
  // shared
  const [busy, setBusy] = createSignal(false);
  const [pendingDelete, setPendingDelete] = createSignal<Profile | null>(null);
  const [deleting, setDeleting] = createSignal(false);
  // Only one sign-in form is shown at a time so the menu stays calm.
  const [addMethod, setAddMethod] = createSignal<"offline" | "elyby" | "microsoft" | null>(null);

  const methodLabel = () => {
    switch (addMethod()) {
      case "offline":
        return "ADD OFFLINE ACCOUNT";
      case "elyby":
        return "ADD ELY.BY ACCOUNT";
      case "microsoft":
        return "ADD MICROSOFT ACCOUNT";
      default:
        return "ADD AN ACCOUNT";
    }
  };

  // Start from the method picker every time the menu is reopened, and do not
  // carry a half-typed sign-in form (or its error) between sessions.
  createEffect(() => {
    if (props.open) return;
    setAddMethod(null);
    setValidation("");
    setElyError("");
    setMicrosoftError("");
    setMicrosoftUserCode("");
  });

  // This menu is positioned inside the sidebar rather than using the shared
  // Modal, so give it the same dialog behaviour: focus moves in, Tab stays
  // inside, Escape closes it, and focus returns to the trigger.
  let panel: HTMLDivElement | undefined;
  createEffect(() => {
    if (!props.open) return;
    const token = beginDialog();
    const restore =
      document.activeElement instanceof HTMLElement && document.activeElement !== document.body
        ? document.activeElement
        : null;
    const focusables = () =>
      panel ? Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)) : [];
    queueMicrotask(() => focusables()[0]?.focus());

    const onKeyDown = (event: KeyboardEvent) => {
      if (!isTopDialog(token)) return;
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        props.onClose();
        return;
      }
      if (event.key !== "Tab") return;
      const list = focusables();
      if (list.length === 0) return;
      const first = list[0];
      const last = list[list.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    onCleanup(() => {
      document.removeEventListener("keydown", onKeyDown);
      endDialog(token);
      if (restore?.isConnected) restore.focus();
    });
  });

  async function submitOffline(event: Event) {
    event.preventDefault();
    const trimmed = name().trim();
    if (!/^[A-Za-z0-9_]{3,16}$/.test(trimmed)) {
      setValidation("Use 3–16 letters, numbers, or underscores.");
      return;
    }
    setBusy(true);
    setValidation("");
    const created = await addOfflineAccount(trimmed);
    setBusy(false);
    if (created) setName("");
  }

  async function submitElyby(event: Event) {
    event.preventDefault();
    if (!elyUsername().trim() || !elyPassword()) {
      setElyError("Enter your Ely.by username or email and password.");
      return;
    }
    setElyBusy(true);
    setElyError("");
    const created = await addElybyAccount({
      username: elyUsername(),
      password: elyPassword(),
      totp: elyTotp(),
    });
    // Never retain the password after attempting sign-in.
    setElyPassword("");
    setElyTotp("");
    setElyBusy(false);
    if (created) {
      setElyUsername("");
      props.onClose();
    } else {
      setElyError(error() ?? "Ely.by sign-in failed. Check your username, password, and 2FA code.");
    }
  }

  async function submitMicrosoft(event: Event) {
    event.preventDefault();
    if (microsoftBusy()) return;
    const clientId = clientIdInput().trim();
    if (clientId !== microsoftClientId()) updateMicrosoftClientId(clientId);
    setMicrosoftBusy(true);
    setMicrosoftCancelled(false);
    setMicrosoftError("");
    setMicrosoftUserCode("");
    setMicrosoftVerificationUri("");
    setMicrosoftMessage("");
    try {
      const start = await microsoftLoginStart(clientId || microsoftClientId());
      setMicrosoftUserCode(start.user_code);
      setMicrosoftVerificationUri(start.verification_uri);
      setMicrosoftMessage(start.message);
      void openExternal(start.verification_uri);
      const created = await microsoftLoginComplete({
        start,
        shouldCancel: () => microsoftCancelled(),
      });
      if (created) props.onClose();
      else if (!microsoftCancelled() && error()) setMicrosoftError(error() ?? "");
    } catch (e) {
      setMicrosoftError(String(e));
    } finally {
      setMicrosoftBusy(false);
      setMicrosoftCancelled(false);
    }
  }

  async function confirmDelete() {
    const account = pendingDelete();
    if (!account || deleting()) return;
    setDeleting(true);
    await deleteProfile(account.id);
    setDeleting(false);
    setPendingDelete(null);
  }

  return (
    <>
      <Show when={props.open}>
        <div class="menu-backdrop" onClick={props.onClose} />
        <div
          class="account-menu account-menu--wide"
          role="dialog"
          aria-modal="true"
          aria-label="Accounts"
          ref={panel}
        >
          <div class="account-menu-head">
            <span>ACCOUNTS</span>
            <button type="button" class="icon-button" onClick={props.onClose} aria-label="Close">
              <Close size={16} />
            </button>
          </div>

          <div class="account-menu-list">
            <Show
              when={profiles().length > 0}
              fallback={
                <div class="account-menu-empty">
                  No accounts yet. Create an offline profile, sign in with Ely.by, or add a Microsoft
                  account.
                </div>
              }
            >
              <For each={profiles()}>
                {(account) => (
                  <div
                    class="account-row"
                    classList={{ "account-row--active": account.id === profile()?.id }}
                  >
                    <button
                      type="button"
                      class="account-row-main"
                      onClick={async () => {
                        await setActiveProfile(account.id);
                        props.onClose();
                      }}
                    >
                      <SkinHead src={account.avatar} size={30} class="account-row-avatar" />
                      <span class="account-row-copy">
                        <span class="account-row-name">{account.name}</span>
                        <span class="account-row-kind">{accountKind(account)} account</span>
                      </span>
                      <Show when={account.id === profile()?.id}>
                        <span class="account-row-check">
                          <Check size={14} />
                        </span>
                      </Show>
                    </button>
                    <button
                      type="button"
                      class="account-row-delete"
                      title={`Delete ${account.name}`}
                      aria-label={`Delete ${account.name}`}
                      onClick={() => setPendingDelete(account)}
                    >
                      <Trash size={14} />
                    </button>
                  </div>
                )}
              </For>
            </Show>
          </div>

          <div class="account-menu-sections">
            <div class="account-add-head">
              <span class="account-form-label">{methodLabel()}</span>
              <Show when={addMethod()}>
                <button
                  type="button"
                  class="link-button"
                  onClick={() => setAddMethod(null)}
                >
                  Choose another type
                </button>
              </Show>
            </div>

            <Show when={addMethod() === null}>
              <div class="account-methods" role="group" aria-label="Account type">
                <button
                  type="button"
                  class="account-method"
                  onClick={() => setAddMethod("offline")}
                >
                  <span class="account-method-icon">
                    <User size={16} />
                  </span>
                  <span class="account-method-copy">
                    <strong>Offline</strong>
                    <small>Local profile · no password</small>
                  </span>
                  <ArrowRight size={15} class="account-method-arrow" />
                </button>
                <button
                  type="button"
                  class="account-method"
                  onClick={() => setAddMethod("elyby")}
                >
                  <span class="account-method-badge">E</span>
                  <span class="account-method-copy">
                    <strong>Ely.by</strong>
                    <small>Custom skin with a password sign-in</small>
                  </span>
                  <ArrowRight size={15} class="account-method-arrow" />
                </button>
                <button
                  type="button"
                  class="account-method"
                  onClick={() => setAddMethod("microsoft")}
                >
                  <span class="account-method-badge">M</span>
                  <span class="account-method-copy">
                    <strong>Microsoft</strong>
                    <small>Your official Minecraft account</small>
                  </span>
                  <ArrowRight size={15} class="account-method-arrow" />
                </button>
              </div>
            </Show>

            <Show when={addMethod() === "offline"}>
              <form class="account-form" onSubmit={submitOffline}>
                <div class="account-form-row">
                  <input
                    id="offline-username"
                    class="text-input"
                    value={name()}
                    maxlength="16"
                    placeholder="Username"
                    autocomplete="off"
                    spellcheck={false}
                    aria-label="Offline username"
                    onInput={(event) => setName(event.currentTarget.value)}
                  />
                  <button
                    type="submit"
                    class="btn btn--primary btn--square"
                    disabled={busy()}
                    title="Create offline account"
                    aria-label="Create offline account"
                  >
                    <Plus size={17} />
                  </button>
                </div>
                <p class="form-hint">3–16 letters, numbers, or underscores. No sign-in needed.</p>
                <Show when={validation()}>
                  <p class="form-error">{validation()}</p>
                </Show>
              </form>
            </Show>

            <Show when={addMethod() === "elyby"}>
              <form class="account-form" onSubmit={submitElyby}>
                <input
                  id="ely-username"
                  class="text-input"
                  value={elyUsername()}
                  placeholder="Ely.by username or email"
                  autocomplete="username"
                  spellcheck={false}
                  aria-label="Ely.by username or email"
                  onInput={(event) => setElyUsername(event.currentTarget.value)}
                />
                <input
                  class="text-input"
                  type="password"
                  value={elyPassword()}
                  placeholder="Password"
                  aria-label="Ely.by password"
                  autocomplete="current-password"
                  onInput={(event) => setElyPassword(event.currentTarget.value)}
                />
                <input
                  class="text-input"
                  value={elyTotp()}
                  placeholder="2FA code (if enabled)"
                  aria-label="Ely.by two-factor code"
                  autocomplete="one-time-code"
                  inputmode="numeric"
                  onInput={(event) => setElyTotp(event.currentTarget.value)}
                />
                <button type="submit" class="btn btn--primary" disabled={elyBusy()}>
                  {elyBusy() ? "Signing in…" : "Sign in with Ely.by"}
                </button>
                <Show when={elyError()}>
                  <p class="form-error">{elyError()}</p>
                </Show>
              </form>
            </Show>

            <Show when={addMethod() === "microsoft"}>
              <form class="account-form" onSubmit={submitMicrosoft}>
                <input
                  id="microsoft-client-id-inline"
                  class="text-input"
                  value={clientIdInput()}
                  placeholder="Azure application (client) ID"
                  spellcheck={false}
                  aria-label="Azure application client ID"
                  onInput={(event) => setClientIdInput(event.currentTarget.value)}
                />
                <button type="submit" class="btn btn--primary" disabled={microsoftBusy()}>
                  {microsoftBusy() ? "Waiting for Microsoft…" : "Sign in with Microsoft"}
                </button>
                <button
                  type="button"
                  class="link-button"
                  onClick={() => {
                    props.onClose();
                    setCurrentTab("settings");
                  }}
                >
                  How to get a client ID
                </button>
                <Show when={microsoftUserCode()}>
                  <div class="microsoft-device-code">
                    <p>Enter this code at Microsoft:</p>
                    <code class="device-code">{microsoftUserCode()}</code>
                    <p class="form-hint">{microsoftMessage()}</p>
                    <button
                      type="button"
                      class="link-button"
                      onClick={() => void openExternal(microsoftVerificationUri())}
                    >
                      Open Microsoft sign-in
                    </button>
                    <button
                      type="button"
                      class="btn btn--ghost btn--small"
                      onClick={() => setMicrosoftCancelled(true)}
                    >
                      Cancel
                    </button>
                  </div>
                </Show>
                <Show when={microsoftError()}>
                  <p class="form-error">{microsoftError()}</p>
                </Show>
              </form>
            </Show>
          </div>

          <p class="account-menu-note">
            Accounts are stored on this computer. Passwords are never saved; Ely.by and Microsoft
            session tokens stay on this machine and are only sent to their own sign-in services.
          </p>
        </div>
      </Show>

      <Show when={pendingDelete()}>
        {(account) => (
          <Modal
            title={`Delete ${accountKind(account())} account`}
            subtitle="This removes the profile from this computer only."
            width="420px"
            onClose={() => {
              if (!deleting()) setPendingDelete(null);
            }}
          >
            <p class="install-state-text">
              Delete <strong>{account().name}</strong>? The account will no longer be available in
              this launcher. Game files, worlds, mods, and per-instance data are not touched.
            </p>
            <div class="modal-actions">
              <button
                type="button"
                class="btn btn--ghost"
                disabled={deleting()}
                onClick={() => setPendingDelete(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                class="btn btn--danger"
                disabled={deleting()}
                onClick={() => void confirmDelete()}
              >
                <Trash size={15} />
                {deleting() ? "Deleting…" : "Delete account"}
              </button>
            </div>
          </Modal>
        )}
      </Show>
    </>
  );
}

export default AccountMenu;
