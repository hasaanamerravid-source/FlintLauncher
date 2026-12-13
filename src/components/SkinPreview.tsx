import { createSignal, For } from "solid-js";
import steve from "../assets/images/steve-skin.png";

/**
 * Skin geometry is described in Minecraft skin pixels, not screen pixels, so
 * the same face data can be rendered at any size. The front view of a player
 * model is 16 × 32 skin pixels; the legacy 64 × 32 format mirrors the right
 * arm and leg onto the left side and has no second (overlay) layer.
 */
const MODEL_W = 16;
const MODEL_H = 32;
const SCALE = 8;

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Layer {
  name: string;
  box: Rect;
  /** Source rectangle inside the skin texture, in skin pixels. */
  src: Rect;
  overlay?: boolean;
}

function skinLayers(slim: boolean, legacy: boolean): Layer[] {
  const armW = slim ? 3 : 4;
  const armOffset = slim ? 1 : 0;
  const layers: Layer[] = [
    // Head: front face and hat overlay.
    { name: "head", box: { x: 4, y: 0, w: 8, h: 8 }, src: { x: 8, y: 8, w: 8, h: 8 } },
    // Body.
    { name: "body", box: { x: 4, y: 8, w: 8, h: 12 }, src: { x: 20, y: 20, w: 8, h: 12 } },
    // Arms. Classic is 4 px wide, slim is 3 px wide and inset by one pixel.
    {
      name: "arm-right",
      box: { x: armOffset, y: 8, w: armW, h: 12 },
      src: { x: 44, y: 20, w: armW, h: 12 },
    },
    {
      name: "arm-left",
      box: { x: 12, y: 8, w: armW, h: 12 },
      // Legacy skins mirror the right arm; modern skins have a separate left.
      src: legacy ? { x: 44, y: 20, w: armW, h: 12 } : { x: 36, y: 52, w: armW, h: 12 },
    },
    // Legs.
    {
      name: "leg-right",
      box: { x: 4, y: 20, w: 4, h: 12 },
      src: { x: 4, y: 20, w: 4, h: 12 },
    },
    {
      name: "leg-left",
      box: { x: 8, y: 20, w: 4, h: 12 },
      src: legacy ? { x: 4, y: 20, w: 4, h: 12 } : { x: 20, y: 52, w: 4, h: 12 },
    },
  ];

  if (legacy) return layers;

  // Second layer (hat, jacket, sleeves, trousers). Drawn above the base so
  // transparent pixels in the overlay let the skin underneath show through.
  layers.push(
    {
      name: "head-overlay",
      box: { x: 4, y: 0, w: 8, h: 8 },
      src: { x: 40, y: 8, w: 8, h: 8 },
      overlay: true,
    },
    {
      name: "body-overlay",
      box: { x: 4, y: 8, w: 8, h: 12 },
      src: { x: 20, y: 36, w: 8, h: 12 },
      overlay: true,
    },
    {
      name: "arm-right-overlay",
      box: { x: armOffset, y: 8, w: armW, h: 12 },
      src: { x: 44, y: 36, w: armW, h: 12 },
      overlay: true,
    },
    {
      name: "arm-left-overlay",
      box: { x: 12, y: 8, w: armW, h: 12 },
      src: { x: 52, y: 52, w: armW, h: 12 },
      overlay: true,
    },
    {
      name: "leg-right-overlay",
      box: { x: 4, y: 20, w: 4, h: 12 },
      src: { x: 4, y: 36, w: 4, h: 12 },
      overlay: true,
    },
    {
      name: "leg-left-overlay",
      box: { x: 8, y: 20, w: 4, h: 12 },
      src: { x: 4, y: 52, w: 4, h: 12 },
      overlay: true,
    },
  );

  return layers;
}

function urlFor(src: string): string {
  // Escape the characters that can terminate a CSS string, so a remote skin
  // URL cannot inject extra declarations into the inline style.
  const escaped = src
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/[\n\r\f]/g, "");
  return `url("${escaped}")`;
}

function layerStyle(layer: Layer, image: string) {
  const { box, src } = layer;
  return {
    left: `${box.x * SCALE}px`,
    top: `${box.y * SCALE}px`,
    width: `${box.w * SCALE}px`,
    height: `${box.h * SCALE}px`,
    "background-image": image,
    // `auto` height keeps skin pixels square for both 64×64 and legacy
    // 64×32 textures instead of stretching a legacy skin to 512×512.
    "background-size": `${64 * SCALE}px auto`,
    "background-position": `-${src.x * SCALE}px -${src.y * SCALE}px`,
  };
}

interface SkinPreviewProps {
  src?: string | null;
  alt?: string;
  slim?: boolean;
}

/**
 * Full 2D player built from the skin texture. Used on the Skins page, where a
 * complete character is the point. Compact account surfaces use {@link SkinHead}
 * instead so a raw texture is never shown as an avatar.
 */
function SkinPreview(props: SkinPreviewProps) {
  const [legacy, setLegacy] = createSignal(false);
  const source = () => props.src || steve;
  const image = () => urlFor(source());
  const layers = () => skinLayers(Boolean(props.slim), legacy());

  return (
    <div
      class="skin-preview"
      style={{ width: `${MODEL_W * SCALE}px`, height: `${MODEL_H * SCALE}px` }}
      role="img"
      aria-label={props.alt ?? "Current skin preview"}
    >
      <div class="skin-figure">
        <For each={layers()}>
          {(layer) => (
            <div
              class="skin-piece"
              classList={{
                [`skin-piece--${layer.name}`]: true,
                "skin-piece--overlay": Boolean(layer.overlay),
              }}
              style={layerStyle(layer, image())}
            />
          )}
        </For>
      </div>
      {/* Detects legacy 64×32 textures so mirrored limbs are used and the
          empty second-layer regions are not sampled. Never displayed. */}
      <img
        class="skin-probe"
        src={source()}
        alt=""
        aria-hidden="true"
        onLoad={(event) => setLegacy(event.currentTarget.naturalHeight < 64)}
        onError={() => setLegacy(false)}
      />
    </div>
  );
}

interface SkinHeadProps {
  src?: string | null;
  size?: number;
  class?: string;
}

/**
 * The player's head (face + hat layer) cropped straight out of a skin texture.
 * Used anywhere an account avatar appears: sidebar, account list, settings.
 */
export function SkinHead(props: SkinHeadProps) {
  const size = () => props.size ?? 32;
  const source = () => props.src || steve;
  return (
    <span
      class={`skin-head${props.class ? ` ${props.class}` : ""}`}
      style={{ width: `${size()}px`, height: `${size()}px` }}
      aria-hidden="true"
    >
      <span
        class="skin-head__layer"
        style={{
          "background-image": urlFor(source()),
          "background-size": `${8 * size()}px auto`,
          "background-position": `-${size()}px -${size()}px`,
        }}
      />
      <span
        class="skin-head__layer skin-head__overlay"
        style={{
          "background-image": urlFor(source()),
          "background-size": `${8 * size()}px auto`,
          "background-position": `-${5 * size()}px -${size()}px`,
        }}
      />
    </span>
  );
}

export default SkinPreview;
