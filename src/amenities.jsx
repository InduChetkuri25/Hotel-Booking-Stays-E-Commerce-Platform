import {
  MountainSnow,
  Wifi,
  Coffee,
  Soup,
  Utensils,
  Car,
  Waves,
  Snowflake,
  CookingPot,
  Accessibility,
  PawPrint,
  PlugZap,
  Star,
} from "lucide-react";
import { facilities, views, mealKeys, choices } from "./guide.js";
import "./amenities.css";

const icons = {
  view: MountainSnow,
  wifi: Wifi,
  breakfast: Coffee,
  lunch: Soup,
  dinner: Utensils,
  parking: Car,
  pool: Waves,
  ac: Snowflake,
  restaurant: CookingPot,
  access: Accessibility,
  pets: PawPrint,
  ev: PlugZap,
};
const keys = Object.keys(facilities);
export function FactTags({
  facts = {},
  sample = false,
  mine = false,
  hideEmpty = false,
}) {
  const known = keys.filter((k) => facts[k]);
  if (!known.length)
    return hideEmpty ? null : (
      <small className="fact-unknown">Views, meals & Wi-Fi unconfirmed</small>
    );
  return (
    <div className="fact-summary">
      {!sample && <small>{mine ? "Your notes" : "Wikivoyage · 2016"}</small>}
      <div className="fact-tags">
        {known.slice(0, 5).map((key) => {
          const Icon = icons[key],
            value = facts[key];
          return (
            <span
              key={key}
              className={
                ["Unavailable", "None"].includes(value) ? "unavailable" : ""
              }
            >
              <Icon size={14} />
              {key === "view"
                ? value === "None"
                  ? "No view"
                  : value + " view"
                : facilities[key] +
                  (value === "Available" ? "" : " · " + value.toLowerCase())}
            </span>
          );
        })}
      </div>
    </div>
  );
}
export function FactPanel({ facts = {}, personal = {}, sampleScore }) {
  const details = [...keys].sort(
    (a, b) =>
      Number(!!(personal[b] || facts[b])) - Number(!!(personal[a] || facts[a])),
  );
  return (
    <section className="fact-panel">
      <h2>Views, meals & amenities</h2>
      {sampleScore ? (
        <p>
          <Star size={15} fill="currentColor" /> {sampleScore}/5 · Two fictional
          sample reviews. Meal prices are illustrative. Extras are excluded from
          checkout.
        </p>
      ) : (
        <p>
          {Object.keys(facts).length
            ? "Wikivoyage reported these details in 2016. "
            : ""}
          Check with the hotel for current facilities and room views. “Unknown”
          means no information is available.
        </p>
      )}
      <dl>
        {details.map((key) => {
          const Icon = icons[key],
            value = personal[key] || facts[key];
          return (
            <div key={key} className={!value ? "missing" : ""}>
              <dt>
                <Icon size={17} />
                {facilities[key]}
              </dt>
              <dd>
                {value || "Unknown"}
                {personal[key] && <small>My note</small>}
              </dd>
            </div>
          );
        })}
      </dl>
    </section>
  );
}
export function FactEditor({ facts = {}, onChange }) {
  return (
    <details className="fact-editor">
      <summary>Add views, meals & amenities</summary>
      <p>Optional. Save what you experienced on this trip.</p>
      <div className="fact-inputs">
        {keys.map((k) => (
          <label key={k}>
            {facilities[k]}
            <select
              aria-label={facilities[k]}
              value={facts[k] || ""}
              onChange={(e) => {
                const next = { ...facts };
                if (e.target.value) next[k] = e.target.value;
                else delete next[k];
                onChange(next);
              }}
            >
              <option value="">No note</option>
              {choices(k).map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
        ))}
      </div>
    </details>
  );
}
export function FactFilters({ params, update, personal = false }) {
  const needs = new Set((params.get("needs") || "").split(",").filter(Boolean));
  function toggle(key) {
    if (needs.has(key)) needs.delete(key);
    else needs.add(key);
    update({ needs: [...needs].join(",") });
  }
  return (
    <div className="fact-filters">
      <div className="fact-inputs">
        <label>
          Scenic view
          <select
            value={params.get("view") || ""}
            onChange={(e) => update({ view: e.target.value })}
          >
            <option value="">All stays</option>
            <option value="any">Any listed view</option>
            {views.map((v) => (
              <option key={v} value={v}>
                {v} view
              </option>
            ))}
          </select>
        </label>
        {personal && (
          <label>
            Minimum rating
            <select
              value={params.get("min") || ""}
              onChange={(e) => update({ min: e.target.value })}
            >
              <option value="">All ratings</option>
              {[3, 4, 4.5, 5].map((n) => (
                <option key={n} value={n}>
                  {n}+ stars
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <div className="fact-options">
        {[
          "wifi",
          ...mealKeys,
          "included",
          "free",
          "pool",
          "parking",
          "ac",
          "restaurant",
          "pets",
          "ev",
          "access",
        ].map((k) => {
          const Icon = icons[k] || (k === "free" ? Wifi : Coffee);
          return (
            <button
              key={k}
              aria-pressed={needs.has(k)}
              onClick={() => toggle(k)}
            >
              <Icon size={15} />
              {facilities[k] ||
                (k === "free" ? "Free Wi-Fi" : "Breakfast included")}
            </button>
          );
        })}
      </div>
      <p>
        All selected features must match. Meals may cost extra.{" "}
        {personal &&
          "Ratings use your reviews in the directory and sample scores in the simulator."}
      </p>
    </div>
  );
}
