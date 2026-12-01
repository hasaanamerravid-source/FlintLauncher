import { Show } from "solid-js";
import { toast } from "../store";
import { Check, Info } from "./Icons";

function Toast() {
  return (
    <Show when={toast()}>
      {(message) => (
        <div class={`toast toast--${message().kind}`} role="status">
          <span class="toast-icon">
            <Show when={message().kind === "success"} fallback={<Info size={16} />}>
              <Check size={16} />
            </Show>
          </span>
          <span>{message().message}</span>
        </div>
      )}
    </Show>
  );
}

export default Toast;
