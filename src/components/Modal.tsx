import { type JSX, onCleanup, onMount, Show } from "solid-js";
import { Portal } from "solid-js/web";
import { Close } from "./Icons";

interface ModalProps {
  title?: string;
  subtitle?: string;
  width?: string;
  onClose: () => void;
  children: JSX.Element;
}

function Modal(props: ModalProps) {
  onMount(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") props.onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    onCleanup(() => document.removeEventListener("keydown", onKeyDown));
  });

  return (
    <Portal>
      <div class="modal-backdrop" onClick={props.onClose}>
        <div
          class="modal-panel"
          style={{ width: props.width ?? "460px" }}
          role="dialog"
          aria-modal="true"
          aria-label={props.title}
          onClick={(event) => event.stopPropagation()}
        >
          <div class="modal-header">
            <div class="modal-heading">
              <Show when={props.title}>
                <h2 class="modal-title">{props.title}</h2>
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
