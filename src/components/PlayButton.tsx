import { Show } from "solid-js";

interface PlayButtonProps {
  installed: boolean;
  launching: boolean;
  running?: boolean;
  checking?: boolean;
  progress?: number;
  onClick: () => void;
}

function PlayButton(props: PlayButtonProps) {
  const label = () => {
    if (props.running) return "RUNNING";
    if (props.launching) return "LAUNCHING";
    if (props.checking) return "CHECKING";
    return props.installed ? "PLAY" : "INSTALL";
  };

  const busy = () => Boolean(props.launching || props.running || props.checking);

  return (
    <button
      type="button"
      class="play-button"
      classList={{
        "play-button--busy": busy(),
        "play-button--running": Boolean(props.running),
      }}
      disabled={busy()}
      onClick={props.onClick}
      title={
        props.running
          ? "Minecraft is already running"
          : props.installed
            ? "Launch Minecraft"
            : "Install this version (asks for confirmation first)"
      }
    >
      <Show when={props.launching || props.running}>
        <span
          class="play-button-progress"
          style={{
            width: "100%",
            transform: `scaleX(${Math.max(4, Math.min(100, props.progress ?? 0)) / 100})`,
            "transform-origin": "left",
          }}
        />
      </Show>
      <Show when={props.launching || props.checking} fallback={<span>{label()}</span>}>
        <span class="play-button-inner">
          <span class="spinner spinner--dark" />
          {label()}
        </span>
      </Show>
    </button>
  );
}

export default PlayButton;
