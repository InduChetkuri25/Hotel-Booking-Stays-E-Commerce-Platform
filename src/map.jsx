import { geoMercator, geoPath } from "d3-geo";
import { feature } from "topojson-client";
import world from "world-atlas/land-110m.json";
import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
const land = feature(world, world.objects.land);
export default function Explorer({ items }) {
  const location = useLocation();
  const [p, select] = useState(items[0]),
    [zoom, set] = useState(1);
  const projection = geoMercator()
    .center([p.lng, p.lat])
    .scale(550 * zoom)
    .translate([350, 175]);
  return (
    <section className="panel map">
      <svg viewBox="0 0 700 350" aria-label="Location map">
        <rect width="700" height="350" fill="#cde2ec" />
        <path d={geoPath(projection)(land)} fill="#dfead6" stroke="#9eb798" />
        {items.map((v) => {
          const [x, y] = projection([v.lng, v.lat]);
          return (
            <g
              key={v.id}
              onClick={() => select(v)}
              style={{ cursor: "pointer" }}
            >
              <circle
                cx={x}
                cy={y}
                r="7"
                fill={v.id === p.id ? "#b75524" : "#134e41"}
              />
              <text x={x + 12} y={y + 5}>
                {v.city}
              </text>
            </g>
          );
        })}
      </svg>
      <div className="row between">
        <select
          aria-label="Map location"
          value={p.id}
          onChange={(e) => select(items.find((i) => i.id === e.target.value))}
        >
          {items.map((i) => (
            <option key={i.id} value={i.id}>
              {i.name}
            </option>
          ))}
        </select>
        <Link className="textlink" to={"/stay/" + p.id + location.search}>
          {p.name} · {p.address}
        </Link>
        <input
          aria-label="Zoom"
          type="range"
          min="1"
          max="16"
          value={zoom}
          onChange={(e) => set(+e.target.value)}
        />
      </div>
      <small>
        Regional map · Natural Earth · {p.lat.toFixed(3)}, {p.lng.toFixed(3)}
      </small>
    </section>
  );
}
