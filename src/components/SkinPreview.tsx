import { For } from "solid-js";
import steve from "../assets/images/steve.png";

interface Piece {
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  sx: number;
  sy: number;
  sw?: number;
  sh?: number;
}

const SCALE = 4;

// Classic 64×64 Minecraft skin front view. Pixel sprites are cropped with CSS;
// no canvas/CORS access to remote skin servers is needed.
const PIECES: Piece[] = [
  { name: "head", x: 32, y: 0, w: 32, h: 32, sx: 8, sy: 8, sw: 8, sh: 8 },
  { name: "head-overlay", x: 32, y: 0, w: 32, h: 32, sx: 40, sy: 8, sw: 8, sh: 8 },
  { name: "body", x: 32, y: 32, w: 32, h: 48, sx: 20, sy: 20, sw: 8, sh: 12 },
  { name: "body-overlay", x: 32, y: 32, w: 32, h: 48, sx: 20, sy: 36, sw: 8, sh: 12 },
  { name: "right-arm", x: 16, y: 32, w: 16, h: 48, sx: 44, sy: 20, sw: 4, sh: 12 },
  { name: "right-arm-overlay", x: 16, y: 32, w: 16, h: 48, sx: 44, sy: 36, sw: 4, sh: 12 },
  { name: "left-arm", x: 48, y: 32, w: 16, h: 48, sx: 36, sy: 52, sw: 4, sh: 12 },
  { name: "left-arm-overlay", x: 48, y: 32, w: 16, h: 48, sx: 52, sy: 52, sw: 4, sh: 12 },
  { name: "right-leg", x: 32, y: 80, w: 16, h: 48, sx: 4, sy: 20, sw: 4, sh: 12 },
  { name: "right-leg-overlay", x: 32, y: 80, w: 16, h: 48, sx: 4, sy: 36, sw: 4, sh: 12 },
  { name: "left-leg", x: 48, y: 80, w: 16, h: 48, sx: 20, sy: 52, sw: 4, sh: 12 },
  { name: "left-leg-overlay", x: 48, y: 80, w: 16, h: 48, sx: 4, sy: 52, sw: 4, sh: 12 },
];

function piecesForModel(slim: boolean): Piece[] {
  if (!slim) return PIECES;
  return PIECES.map((piece) => {
    if (piece.name.startsWith("right-arm")) {
      return { ...piece, w: 12, sw: 3, x: piece.x + 4 };
    }
    if (piece.name.startsWith("left-arm")) {
      return { ...piece, w: 12, sw: 3, x: piece.x - 4 };
    }
    return piece;
  });
}

function pieceStyle(piece: Piece, image: string) {
  const renderW = piece.w;
  const renderH = piece.h;
  // `w/h` above are rendered px; source extent defaults to rendered/SCALE.
  const sourceW = piece.sw ?? renderW / SCALE;
  const scale = renderW / sourceW; // rendered px per skin pixel (4)
  return {
    left: `${piece.x}px`,
    top: `${piece.y}px`,
    width: `${renderW}px`,
    height: `${renderH}px`,
    "background-image": image,
    "background-size": `${64 * scale}px ${64 * scale}px`,
    "background-position": `-${piece.sx * scale}px -${piece.sy * scale}px`,
  };
}

function SkinPreview(props: { src?: string | null; alt?: string; slim?: boolean }) {
  const source = () => props.src || steve;
  const image = () => `url("${source().replace(/"/g, "%22")}")`;
  const pieces = () => piecesForModel(Boolean(props.slim));

  return (
    <div class="skin-preview" role="img" aria-label={props.alt ?? "Current skin preview"}>
      <div class="skin-figure" style={{ "--skin-image": image() }}>
        <For each={pieces()}>
          {(piece) => (
            <div class="skin-piece" classList={{ [`skin-piece--${piece.name}`]: true }} style={pieceStyle(piece, image())} />
          )}
        </For>
      </div>
      <img class="skin-texture" src={source()} alt="" />
    </div>
  );
}

export default SkinPreview;
