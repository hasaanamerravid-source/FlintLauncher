interface MinecraftLogoProps {
  width?: number;
  height?: number;
}

function MinecraftLogo({ width = 32, height = 32 }: MinecraftLogoProps) {
  return (
    <svg
      width={width}
      height={height}
      viewBox="0 0 128 128"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      class="shrink-0"
    >
      {/* Grass block */}
      <rect x="6" y="6" width="46" height="46" rx="6" fill="#3a3a3a" stroke="#2a2a2a" stroke-width="2" />
      {/* top grass side */}
      <path
        d="M 6 52 L 52 52 L 52 26 L 26 26 Z"
        fill="#2d5a27"
      />
      <path d="M 26 26 L 52 26 L 78 52 L 52 52 Z" fill="#4a8a3a" />
      {/* front dirt side */}
      <path d="M 6 52 L 52 52 L 52 98 L 6 98 Z" fill="#7a5a3a" />
      {/* pixels on top */}
      <rect x="10" y="30" width="8" height="8" fill="#22441c" />
      <rect x="20" y="22" width="8" height="8" fill="#22441c" />
      <rect x="38" y="30" width="8" height="8" fill="#22441c" />
      <rect x="44" y="22" width="8" height="8" fill="#22441c" />
    </svg>
  );
}

export default MinecraftLogo;
