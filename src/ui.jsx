import { FactTags } from "./amenities";
import { createContext, useContext, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Heart, MapPin, Star, House } from "lucide-react";

export const AppContext = createContext(null);
export const useApp = () => useContext(AppContext);
export const today = () =>
  new Date(Date.now() + 19800000).toISOString().slice(0, 10);
export const add = (date, n) =>
  new Date(Date.parse(date) + n * 86400000).toISOString().slice(0, 10);
export const defaults = () => ({
  start: add(today(), 1),
  end: add(today(), 3),
  adults: 2,
  children: 0,
  rooms: 1,
  city: "",
});
export const query = (o) =>
  new URLSearchParams(
    Object.entries(o).filter(([, v]) => v !== "" && v != null),
  ).toString();
export const fields = (e) => Object.fromEntries(new FormData(e.currentTarget));
export const when = (
  date,
  options = { day: "numeric", month: "short", weekday: "short" },
) =>
  new Date(date).toLocaleDateString("en-IN", {
    ...options,
    timeZone: "Asia/Kolkata",
  });
export const places = [
  ["Goa", "India"],
  ["Jaipur", "Rajasthan"],
  ["Manali", "Himachal Pradesh"],
  ["Alleppey", "Kerala"],
  ["Udaipur", "Rajasthan"],
  ["Munnar", "Kerala"],
];
export const kinds = [
  "Hotel",
  "Villa",
  "Resort",
  "Chalet",
  "Homestay",
  "Apartment",
];
export const comforts = [
  "Wi-Fi",
  "Breakfast",
  "Lunch",
  "Dinner",
  "Pool",
  "Garden",
  "Air conditioning",
  "Parking",
];
export function policy(p, arrival) {
  if (p === "Flexible" && arrival && Number.isFinite(Date.parse(arrival))) {
    const deadline = add(arrival, -2);
    if (arrival < today()) return "Cancellation window closed.";
    if (deadline < today()) return "50% refund through arrival day (IST).";
    return (
      "Full refund through " +
      deadline +
      " at 23:59 IST, then 50% through arrival day."
    );
  }
  return p === "Flexible"
    ? "Full refund 2+ days before arrival, 50% after that through arrival day."
    : "Non-refundable. No changes.";
}
export async function api(path, body) {
  if (import.meta.env.MODE === "public-demo") {
    const { demoRequest } = await import("../demo/api.js");
    return demoRequest(path, body);
  }
  const file = body instanceof FormData;
  const res = await fetch(
    "/api" + path,
    body
      ? {
          method: "POST",
          headers: {
            "X-StayNest": "1",
            ...(!file && { "Content-Type": "application/json" }),
          },
          body: file ? body : JSON.stringify(body),
        }
      : {},
  );
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Request failed");
  return data;
}
export function useLoad(path) {
  const [result, set] = useState({}),
    [version, refresh] = useState(0);
  const reload = () => refresh((v) => v + 1);
  useEffect(() => {
    if (!path) return;
    let active = true;
    api(path)
      .then((data) => active && set({ path, data }))
      .catch((err) => active && set({ path, error: err.message }));
    return () => {
      active = false;
    };
  }, [path, version]);
  return [
    path === result.path ? result.data : null,
    reload,
    path === result.path ? result.error : null,
  ];
}
export function Loading({ error }) {
  return (
    <p className="panel" role="status">
      {error || "Loading…"}
    </p>
  );
}
export function Photo({ index, place = false, url, className = "", label }) {
  if (url)
    return <img className={"photo " + className} src={url} alt={label || ""} />;
  if (index == null)
    return (
      <div className="photo placeholder">
        <House />
      </div>
    );
  return (
    <div
      role="img"
      aria-label={label || "StayNest illustration"}
      className={"photo " + className}
      style={{
        backgroundImage:
          "url(" +
          import.meta.env.BASE_URL +
          (place ? "places" : "stays") +
          ".webp)",
        backgroundSize: place ? "300% 200%" : "300% 300%",
        backgroundPosition:
          (index % 3) * 50 +
          "% " +
          Math.floor(index / 3) * (place ? 100 : 50) +
          "%",
      }}
    />
  );
}
export function Like({ p }) {
  const { user, run, refresh } = useApp(),
    nav = useNavigate();
  const liked = user?.likes.includes(p.id);
  return (
    <button
      className="like"
      aria-label={"Save " + p.name}
      aria-pressed={!!liked}
      onClick={() =>
        user
          ? run(async () => {
              await api("/likes/" + p.id, {});
              await refresh();
            })
          : nav("/login")
      }
    >
      <Heart fill={liked ? "currentColor" : "none"} size={19} />
    </button>
  );
}
export function Cards({ items, search }) {
  const { money, t } = useApp();
  return (
    <div className="cards">
      {items.map((p) => (
        <article key={p.id} className="stay">
          <Link to={"/stay/" + p.id + "?" + query(search)}>
            <Photo index={p.photo} url={p.images[0]?.url} label={p.name} />
            <div className="row between mt-4">
              <small>
                <MapPin size={15} />
                {p.city} · {p.kind}
              </small>
              {!p.rating && p.sampleScore && (
                <small>
                  <Star size={15} fill="#d99a31" color="#d99a31" />
                  {p.sampleScore}/5 · Sample
                </small>
              )}
              {p.rating > 0 && (
                <small>
                  <Star size={15} />
                  {p.rating}
                </small>
              )}
            </div>
            <h3>{p.name}</h3>
            {p.facts && <FactTags facts={p.facts} sample />}
            <p className="m-terms">{policy(p.policy, search?.start)}</p>
            <b>{money(p.nightly)}</b> <span className="muted">/ {t.night}</span>
          </Link>
          <Like p={p} />
          {!!p.demo && <span className="badge demo">{t.demo}</span>}
        </article>
      ))}
    </div>
  );
}
export function Page({ title, children, narrow = false, aside }) {
  return (
    <main className={"wrap page " + (narrow ? "narrow" : "")}>
      <div className="row between">
        <h1>{title}</h1>
        {aside}
      </div>
      {children}
    </main>
  );
}
export function Input({ label, type = "text", name, options, ...rest }) {
  return (
    <label>
      {label || name}
      {options ? (
        <select name={name} {...rest}>
          {options.map((o) =>
            Array.isArray(o) ? (
              <option key={o[0]} value={o[0]}>
                {o[1]}
              </option>
            ) : (
              <option key={o}>{o}</option>
            ),
          )}
        </select>
      ) : type === "textarea" ? (
        <textarea required name={name} {...rest} />
      ) : (
        <input required type={type} name={name} {...rest} />
      )}
    </label>
  );
}
export function Price({ price: p }) {
  const { money, t } = useApp();
  return (
    <div className="receipt">
      {p.nights.map((n) => (
        <div key={n.day}>
          <span>
            {when(n.day)} · {n.reason} × {p.rooms}
          </span>
          {money(n.rate * p.rooms)}
        </div>
      ))}
      {[
        [t.extra, p.extra],
        [t.promo, -p.discount],
        [t.points, -p.points],
        [t.tax + " (12%)", p.tax],
        [t.fee + " (3%)", p.fee],
      ]
        .filter(([, v]) => v)
        .map(([k, v]) => (
          <div key={k}>
            <span>{k}</span>
            {money(v)}
          </div>
        ))}
      <div className="total">
        <strong>{t.total}</strong>
        <strong>{money(p.total)}</strong>
      </div>
    </div>
  );
}
