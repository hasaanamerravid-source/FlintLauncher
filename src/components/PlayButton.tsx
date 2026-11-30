import { Show } from "solid-js";

interface PlayButtonProps {
  disabled?: boolean;
  loading?: boolean;
  onLaunch?: () => void;
}

function PlayButton({ disabled = false, loading = false, onLaunch }: PlayButtonProps) {
  const handleClick = () => {
    if (disabled || loading) return;
    onLaunch?.();
  };

  return (
    <button
      onClick={handleClick}
      class={`w-full py-4 px-8 text-lg font-bold rounded-xl transition-all duration-200 shadow-lg flex items-center justify-center gap-2 ${
        disabled || loading
          ? "bg-[#5a5a5a] text-[#8a8a8a] shadow-none cursor-not-allowed"
          : "bg-[#4caf50] text-white hover:bg-[#45a045] hover:shadow-[0_0_20px_rgba(76,175,80,0.5)] hover:-translate-y-[1px] active:bg-[#3d8e3d] active:translate-y-0"
      }`}
      disabled={disabled || loading}
    >
      <Show when={loading}>
        <svg class="w-5 h-5 animate-spin" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
          <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
          <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
        </svg>
        <span>Launching...</span>
      </Show>
      <Show when={!loading}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
          <path d="M8 5v14l11-7z" />
        </svg>
        <span>Play</span>
      </Show>
    </button>
  );
}

export default PlayButton;
