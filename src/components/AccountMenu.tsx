import { createSignal, For, onCleanup, onMount, Show } from "solid-js";
import {
  addOfflineAccount,
  deleteProfile,
  profile,
  profiles,
  setActiveProfile,
} from "../store";
import type { Profile } from "../types";
import { Check, Close, Plus, Trash } from "./Icons";
import Modal, { hasOpenModal } from "./Modal";
import steve from "../assets/images/steve.png";

interface AccountMenuProps {
  open: boolean;
  onClose: () => void;
}

function AccountMenu(props: AccountMenuProps) {
  const [name, setName] = createSignal("");
  const [busy, setBusy] = createSignal(false);
  const [validation, setValidation] = createSignal("");
  const [pendingDelete, setPendingDelete] = createSignal<Profile | null>(null);
  const [deleting, setDeleting] = createSignal(false);

  onMount(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      // The delete confirmation handles its own Escape key, and an open modal
      // owns Escape so the menu cannot close behind it.
      if (event.key === "Escape" && props.open && !pendingDelete() && !hasOpenModal())
        props.onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    onCleanup(() => document.removeEventListener("keydown", onKeyDown));
  });

  async function submit(event: Event) {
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
        <div class="account-menu" role="dialog" aria-label="Offline accounts">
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
                  No offline accounts yet. Create one below to play without signing in.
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
                      <img class="account-row-avatar" src={account.avatar || steve} alt="" />
                      <span class="account-row-copy">
                        <span class="account-row-name">{account.name}</span>
                        <span class="account-row-kind">Offline profile</span>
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

          <form class="account-form" onSubmit={submit}>
            <label class="account-form-label" for="offline-username">
              ADD OFFLINE ACCOUNT
            </label>
            <div class="account-form-row">
              <input
                id="offline-username"
                class="text-input"
                value={name()}
                maxlength="16"
                placeholder="Username"
                autocomplete="off"
                spellcheck={false}
                onInput={(event) => setName(event.currentTarget.value)}
              />
              <button
                type="submit"
                class="btn btn--primary btn--square"
                disabled={busy()}
                title="Create offline account"
              >
                <Plus size={17} />
              </button>
            </div>
            <Show when={validation()}>
              <p class="form-error">{validation()}</p>
            </Show>
          </form>

          <p class="account-menu-note">
            Offline accounts are stored on this computer. No Microsoft or Mojang sign-in is used.
          </p>
        </div>
      </Show>

      <Show when={pendingDelete()}>
        {(account) => (
          <Modal
            title="Delete offline account"
            subtitle="This removes the profile from this computer only."
            width="420px"
            onClose={() => {
              if (!deleting()) setPendingDelete(null);
            }}
          >
            <p class="install-state-text">
              Delete <strong>{account().name}</strong>? The account will no longer be available in
              this launcher. Game files and worlds are not touched.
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
