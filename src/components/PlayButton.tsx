import { Show } from "solid-js";

interface PlayButtonProps {
  installed: boolean;
  launching: boolean;
  checking?: boolean;
  onClick: () => void;
}

function PlayButton(props: PlayButtonProps) {
  const label = () => {
    if (props.launching) return "LAUNCHING";
    if (props.checking) return "CHECKING";
    return props.installed ? "PLAY" : "INSTALL";
  };

  return (
    <button
      type="button"
      class="play-button"
      classList={{ "play-button--busy": props.launching || props.checking }}
      disabled={props.launching || props.checking}
      onClick={props.onClick}
      title={
        props.installed
          ? "Launch Minecraft"
          : "Install this version (asks for confirmation first)"
      }
    >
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
