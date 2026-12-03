interface ToggleSwitchProps {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  disabled?: boolean;
}

function ToggleSwitch(props: ToggleSwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={props.checked}
      aria-label={props.label}
      class="toggle-switch"
      classList={{ "toggle-switch--on": props.checked }}
      disabled={props.disabled}
      onClick={() => props.onChange(!props.checked)}
    >
      <span class="toggle-switch-track" aria-hidden="true">
        <span class="toggle-switch-thumb" />
      </span>
      <span class="toggle-switch-label">{props.checked ? "On" : "Off"}</span>
    </button>
  );
}

export default ToggleSwitch;
