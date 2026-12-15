import "./art.css";

import { gallery } from "./artwork.js";
export { artwork } from "./artwork.js";
export function HotelArt({ hotel, index = 0 }) {
  const [set, tile] = gallery(hotel)[index].split("-");
  return (
    <div
      className="hotel-art"
      data-art={set + "-" + tile}
      role="img"
      aria-label={"AI illustration for " + hotel.name}
    >
      <div
        style={{
          backgroundImage:
            'url("' + import.meta.env.BASE_URL + set + ".webp" + '")',
          backgroundPosition:
            (tile % 3) * 50 + "% " + Math.floor(tile / 3) * 50 + "%",
        }}
      />
      <span>AI illustration</span>
    </div>
  );
}
