import { createUniqueId, type JSX, onCleanup, onMount, Show } from "solid-js";
import { Portal } from "solid-js/web";
import { Close } from "./Icons";

interface ModalProps {
  title?: string;
  subtitle?: string;
  width?: string;
  onClose: () => void;
  children: JSX.Element;
}

export const FOCUSABLE =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

// Stacking order of open dialogs. Escape and Tab must only affect the topmost
// dialog; otherwise one Escape closes every modal opened on top of another.
const modalStack: symbol[] = [];

/** True while any Modal is open. Global keyboard shortcuts use this so they
 * do not fire behind a dialog. */
export function hasOpenModal(): boolean {
  return modalStack.length > 0;
}

/** Register a custom-positioned dialog (not the shared Modal) in the same
 * stack, so Escape, Tab and global shortcuts behave identically. */
export function beginDialog(): symbol {
  const token = Symbol("dialog");
  modalStack.push(token);
  return token;
}

export function endDialog(token: symbol) {
  const index = modalStack.lastIndexOf(token);
  if (index !== -1) modalStack.splice(index, 1);
}

export function isTopDialog(token: symbol): boolean {
  return modalStack[modalStack.length - 1] === token;
}

function Modal(props: ModalProps) {
  let panel: HTMLDivElement | undefined;
  let restore: HTMLElement | null = null;
  const titleId = createUniqueId();

  onMount(() => {
    const token = beginDialog();
    restore = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const focusables = () =>
      panel ? Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)) : [];

    // Move focus into the dialog without stealing it from a text field the
    // caller may have auto-focused.
    const items = focusables();
    const first = items.find((item) => item.dataset.autofocus === "true") ?? items[0];
    first?.focus();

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
      const firstItem = list[0];
      const lastItem = list[list.length - 1];
      if (event.shiftKey && document.activeElement === firstItem) {
        event.preventDefault();
        lastItem.focus();
      } else if (!event.shiftKey && document.activeElement === lastItem) {
        event.preventDefault();
        firstItem.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    onCleanup(() => {
      document.removeEventListener("keydown", onKeyDown);
      endDialog(token);
      // Return focus to the trigger, or to the dialog still underneath when
      // the two were swapped and the original trigger is gone.
      if (restore?.isConnected) {
        restore.focus();
      } else {
        const remaining = document.querySelector<HTMLElement>('[role="dialog"][aria-modal="true"]');
        remaining?.querySelector<HTMLElement>(FOCUSABLE)?.focus();
      }
    });
  });

  return (
    <Portal>
      <div class="modal-backdrop" onClick={props.onClose}>
        <div
          class="modal-panel"
          style={{ width: props.width ?? "460px" }}
          role="dialog"
          aria-modal="true"
          aria-labelledby={props.title ? titleId : undefined}
          ref={panel}
          onClick={(event) => event.stopPropagation()}
        >
          <div class="modal-header">
            <div class="modal-heading">
              <Show when={props.title}>
                <h2 class="modal-title" id={titleId}>
                  {props.title}
                </h2>
              </Show>
              <Show when={props.subtitle}>
                <p class="modal-subtitle">{props.subtitle}</p>
              </Show>
            </div>
            <button type="button" class="modal-close" onClick={props.onClose} aria-label="Close">
              <Close size={18} />
            </button>
          </div>
          <div class="modal-content">{props.children}</div>
        </div>
      </div>
    </Portal>
  );
}

export default Modal;
