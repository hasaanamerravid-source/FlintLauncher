import { For } from "solid-js";
import { dismissToast, toasts } from "../store";
import { Check, Close, Info } from "./Icons";

function Toast() {
  return (
    <div class="toast-stack" aria-live="polite" aria-atomic="false">
      <For each={toasts()}>
        {(message) => (
          <div class={`toast toast--${message.kind}`} role="status">
            <span class="toast-icon">
              {message.kind === "success" ? <Check size={16} /> : <Info size={16} />}
            </span>
            <span class="toast-text">{message.message}</span>
            <button
              type="button"
              class="toast-close"
              onClick={() => dismissToast(message.id)}
              aria-label="Dismiss notification"
            >
              <Close size={13} />
            </button>
          </div>
        )}
      </For>
    </div>
  );
}

export default Toast;
