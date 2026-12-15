import { FactTags, FactPanel, FactFilters } from "../amenities";
import {
  findHotels,
  suggestPlaces,
  factsFor,
  matchesFacts,
  hasCenter,
  facilities,
} from "../guide";
import { nearMe } from "../places";
import { sampleById, sampleMatches } from "./scenarios";
import { Photo } from "../ui";
import { useEffect, useMemo, useState, useRef } from "react";
import {
  Link,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import {
  MapPin,
  Star,
  ArrowLeft,
  ArrowRight,
  Heart,
  Search,
  Route,
  SlidersHorizontal,
  Landmark,
  Trees,
  Building2,
  Waves,
  LayoutGrid,
  ExternalLink,
  Camera,
  ChevronRight,
  PenLine,
  X,
  Globe,
  Compass,
  MapPinned,
  Image,
} from "lucide-react";
import { useApp, Input, Loading } from "../ui";
import { hotels, regions } from "../india.json";
import { cities, clean, tally, sorted } from "../regions";
import { km, photos } from "../commons";
import { HotelArt, artwork } from "./art";
import { maps, ReviewBlock, Share } from "./reviews";
import { reviewFor } from "./journal";

const connected = import.meta.env.MODE !== "public-demo";
const groups = [
  ["", "All styles", LayoutGrid],
  ["heritage", "Heritage", Landmark],
  ["coast", "Coast", Waves],
  ["hills", "Hills", Trees],
  ["city", "City", Building2],
];
const heartName = (h) => "Save " + h.name;
function Save({ h }) {
  const { saved, toggleSave } = useApp();
  return (
    <button
      className="m-round m-fav"
      aria-label={heartName(h)}
      aria-pressed={saved.includes(h.id)}
      onClick={() => toggleSave(h.id)}
    >
      <Heart size={20} fill={saved.includes(h.id) ? "currentColor" : "none"} />
    </button>
  );
}
export function HotelCard({ h, from, to }) {
  const { reviews } = useApp();
  const review = reviews[h.id];
  return (
    <article className="m-hotel">
      <div className="m-preview">
        <HotelArt hotel={h} />
        <div className="m-info">
          <div id={"where-" + h.id} className="m-place">
            <MapPin size={14} />
            {h.near} · {regions[h.region]}
          </div>
          <h3>
            <Link
              className="m-open"
              to={"/hotel/" + h.id}
              aria-describedby={"where-" + h.id + " facts-" + h.id}
            >
              <span className="sr-only">View </span>
              {h.name}
            </Link>
          </h3>
          {h.nearKm != null && (
            <p className="m-sub">Nearby · {h.nearKm} km from centre</p>
          )}
          {h.distances && (
            <div className="m-distance">
              {h.origins.map((city, i) => (
                <span key={city}>
                  {city} · {h.distances[i]} km
                </span>
              ))}
            </div>
          )}
          <div id={"facts-" + h.id}>
            <FactTags
              facts={
                h.facts &&
                Object.fromEntries(
                  Object.entries(h.facts).filter(
                    ([key]) => !review?.facts?.[key],
                  ),
                )
              }
              hideEmpty={!!review?.facts}
            />
            {review?.facts && <FactTags facts={review.facts} mine />}
          </div>
        </div>
      </div>
      <Save h={h} />
      <div className="m-controls">
        <Link to={"/review/" + h.id}>
          {review ? (
            <>
              <Star size={16} fill="#dfa037" color="#dfa037" />
              Your rating · {review.stars}/5
            </>
          ) : (
            <>
              <PenLine size={16} /> Write a review
            </>
          )}
        </Link>
        <a href={maps(h)} rel="noreferrer">
          Maps & ratings <ExternalLink size={15} />
        </a>
      </div>
    </article>
  );
}
export function CardList({ list, from, to }) {
  const { key } = useLocation();
  const [size, more] = useState(
    () => Number(sessionStorage.getItem("cards-" + key)) || 10,
  );
  return (
    <>
      <div className="m-grid">
        {list.slice(0, size).map((h) => (
          <HotelCard key={h.id} h={h} from={from} to={to} />
        ))}
      </div>
      {size < list.length && (
        <button
          className="outline m-more"
          onClick={() => {
            sessionStorage.setItem("cards-" + key, String(size + 12));
            more(size + 12);
          }}
        >
          Show more hotels <ArrowRight size={16} />
        </button>
      )}
    </>
  );
}
function Examples({ list }) {
  const { money } = useApp();
  const [limit, show] = useState(9);
  return (
    <>
      <p className="m-disclaimer">
        Fictional stays with sample reviews and simulated checkout. No real
        reservation or payment.
      </p>
      <div className="m-grid">
        {list.slice(0, limit).map((s) => (
          <article key={s.id} className="m-hotel m-example">
            <Link to={"/stay/" + s.id}>
              <Photo
                index={s.photo ?? Number(s.id.slice(5))}
                label={"Illustration for " + s.name}
              />
              <div className="m-info">
                <div className="row between">
                  <span className="m-place">{s.city} · Demo</span>
                  <b className="score">
                    <Star size={14} fill="currentColor" />
                    {s.score}/5 · Sample
                  </b>
                </div>
                <h3>{s.name}</h3>
                <FactTags facts={s.facts} sample />
                <small>
                  {s.rate ? "From " + money(s.rate) + " / night · " : ""}Check
                  dates <ArrowRight size={14} />
                </small>
              </div>
            </Link>
          </article>
        ))}
      </div>
      {limit < list.length && (
        <button className="outline m-more" onClick={() => show(limit + 9)}>
          More demo stays
        </button>
      )}
    </>
  );
}
export function Explore() {
  const [params, set] = useSearchParams();
  const { reviews } = useApp();
  const demo = !connected && params.get("mode") === "demo";
  const hasFilters = !!(
    params.get("view") ||
    params.get("needs") ||
    params.get("min")
  );
  const term = params.get("q") || "",
    region = params.get("region") || "",
    group = params.get("style") || "";
  const from = params.get("from"),
    to = params.get("to");
  const halfway =
    !demo && Object.hasOwn(cities, from) && Object.hasOwn(cities, to);
  const third = params.get("third");
  const origins = [from, to, ...(Object.hasOwn(cities, third) ? [third] : [])];
  const invalid = halfway && new Set(origins).size !== origins.length;
  const [filter, open] = useState(!!(region || halfway || hasFilters));
  function update(values) {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(values))
      v ? next.set(k, v) : next.delete(k);
    set(next, { replace: true });
  }
  const matches = useMemo(() => {
    if (invalid) return [];
    const found = findHotels(Object.fromEntries(params), reviews, artwork);
    if (!halfway) return found;
    return found
      .filter((h) => h.point)
      .map((h) => ({
        ...h,
        origins,
        distances: origins.map((city) => Math.round(km(cities[city], h.point))),
      }))
      .sort((a, b) => Math.max(...a.distances) - Math.max(...b.distances));
  }, [params, reviews, halfway, from, to]);
  const examples = useMemo(() => {
    const filters = Object.fromEntries(params);
    const list = Array.from(sampleById.values()).filter(
      (s) =>
        (!region || s.region === region) &&
        sampleMatches(s, term) &&
        matchesFacts(s.facts, s.score, filters),
    );
    if (filters.sort === "rating") list.sort((a, b) => b.score - a.score);
    return list;
  }, [params, region, term]);
  const filtered =
    term ||
    region ||
    group ||
    halfway ||
    hasFilters ||
    params.get("sort") ||
    params.get("nearby");
  const total = demo ? examples.length : matches.length;
  const suggestions = useMemo(
    () => (!total && term && !nearMe(term) ? suggestPlaces(term) : []),
    [term, total],
  );
  return (
    <main className="m-explore">
      <div className="m-mast">
        <div className="row between m-wordmark">
          <div className="row">
            <img width="33" height="33" src="./favicon.svg" alt="" />
            StayNest
          </div>
          {!demo && (
            <button
              className="m-meet"
              aria-pressed={halfway}
              onClick={() => {
                open(true);
                update(
                  halfway
                    ? { from: "", to: "", third: "" }
                    : { from: "Mumbai", to: "Delhi" },
                );
              }}
            >
              <Route size={17} />
              Meet halfway
            </button>
          )}
        </div>
        <div className="m-title">
          <h1>
            Explore <em>India</em>
          </h1>
          <p>1,000 hotels across 28 states and 8 union territories</p>
        </div>
        <div className="m-search">
          <Search size={21} />
          <input
            type="search"
            placeholder="Search hotels, cities or states"
            aria-label="Search hotels"
            value={term}
            list="cities"
            onChange={(e) => update({ q: e.target.value, nearby: "" })}
          />
          <button
            aria-label="Filters"
            aria-expanded={filter}
            onClick={() => open(!filter)}
          >
            <SlidersHorizontal size={19} />
          </button>
        </div>
        <datalist id="cities">
          {Object.keys(cities)
            .sort()
            .map((c) => (
              <option key={c} value={c} />
            ))}
        </datalist>
        {nearMe(term) && (
          <div className="m-manual">
            <Input
              label="Choose a nearby city"
              value=""
              options={[["", "Select a city"], ...Object.keys(cities).sort()]}
              onChange={(e) =>
                update({
                  q: e.target.value,
                  nearby: "1",
                  region: "",
                  from: "",
                  to: "",
                  third: "",
                  mode: "",
                })
              }
            />
            <p>
              Includes directory listings within 35 km of the city centre. Your
              location stays private.
            </p>
          </div>
        )}
        {filter && (
          <section className="m-filters stack">
            <Input
              label="State or union territory"
              value={region}
              options={[
                ["", "All of India"],
                ...sorted.map(([id, name]) => [
                  id,
                  demo ? name : name + " (" + tally[id].length + ")",
                ]),
              ]}
              onChange={(e) => update({ region: e.target.value })}
            />
            {halfway && (
              <>
                <div className="m-pair">
                  {[
                    ["from", from, "First city"],
                    ["to", to, "Second city"],
                  ].map(([key, value, label]) => (
                    <Input
                      key={key}
                      label={label}
                      options={Object.keys(cities).sort()}
                      value={value}
                      onChange={(e) => update({ [key]: e.target.value })}
                    />
                  ))}
                </div>
                <Input
                  label="Third city (optional)"
                  options={[
                    ["", "Two cities only"],
                    ...Object.keys(cities).sort(),
                  ]}
                  value={third || ""}
                  onChange={(e) => update({ third: e.target.value })}
                />
                <p role="status">
                  {invalid
                    ? third
                      ? "Choose three different cities."
                      : "Choose two different cities."
                    : "Hotels with coordinates are ranked by the longest straight-line journey, shortest first. Actual routes and costs vary."}
                </p>
              </>
            )}
            <FactFilters params={params} update={update} personal />
            <button
              className="primary m-done"
              disabled={invalid}
              onClick={() => open(false)}
            >
              Show {total} {demo ? "demo stays" : "directory results"}
            </button>
          </section>
        )}
        <div className="m-chips m-quick">
          <button
            aria-expanded={filter}
            aria-pressed={filter || hasFilters}
            onClick={() => open(!filter)}
          >
            <SlidersHorizontal size={16} />
            Meals & amenities
          </button>
          <button
            aria-label="Scenic views"
            aria-pressed={!!params.get("view")}
            onClick={() => update({ view: params.get("view") ? "" : "any" })}
          >
            <Trees size={16} />
            <span>
              <span className="m-wide">Scenic </span>views
            </span>
          </button>
          <button
            aria-pressed={params.get("sort") === "rating"}
            onClick={() => update({ sort: params.get("sort") ? "" : "rating" })}
          >
            <Star size={16} />
            {demo ? "Top rated" : "My ratings"}
          </button>
          {!demo && term && hasCenter(term) && (
            <button
              aria-pressed={!!params.get("nearby")}
              onClick={() =>
                update({ nearby: params.get("nearby") ? "" : "1" })
              }
            >
              <MapPin size={16} />
              Include nearby · 35 km
            </button>
          )}
        </div>
        {!demo && (filter || group) && (
          <div className="m-chips m-styles" aria-label="Illustration styles">
            {groups.map(([id, label, Icon]) => (
              <button
                key={id}
                aria-pressed={group === id}
                onClick={() => update({ style: id })}
              >
                <Icon size={16} />
                {label}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="m-pad">
        <div className="mode-switch" aria-live="polite">
          <button aria-pressed={!demo} onClick={() => update({ mode: "" })}>
            Directory · {matches.length}
          </button>
          {connected ? (
            <Link
              className="m-account-stays"
              to={"/search?" + new URLSearchParams({ city: term })}
            >
              Account stays
            </Link>
          ) : (
            <button
              aria-pressed={demo}
              onClick={() =>
                update({
                  mode: "demo",
                  from: "",
                  to: "",
                  third: "",
                  style: "",
                  nearby: "",
                })
              }
            >
              Demo stays · {examples.length}
            </button>
          )}
        </div>
        <div className="row between m-list-title">
          <h2>
            {demo
              ? "Rated demo stays"
              : filtered
                ? total + " " + (total === 1 ? "hotel" : "hotels")
                : "Discover stays"}
          </h2>
          {filtered ? (
            <button
              className="textlink"
              onClick={() => {
                open(false);
                set(demo ? { mode: "demo" } : {}, { replace: true });
              }}
            >
              Clear <X size={15} />
            </button>
          ) : (
            <Link to="/plan" className="textlink">
              Plan trip <ChevronRight size={16} />
            </Link>
          )}
        </div>
        {!demo && hasFilters && (
          <p className="m-disclaimer">
            Filtered by historical listings and your notes. Unknown details are
            excluded. Ratings here are your own.
          </p>
        )}
        {!total && (
          <div className="m-empty">
            <Search />
            <b>No matching hotels</b>
            <p>
              {invalid
                ? "Change the repeated city above."
                : nearMe(term)
                  ? "Select a city above to find nearby stays."
                  : "Try another name or clear the filters."}
            </p>
            {suggestions.length > 0 && (
              <div className="row">
                <span>Try</span>
                {suggestions.map((city) => (
                  <button
                    className="outline"
                    key={city}
                    onClick={() => update({ q: city, nearby: "" })}
                  >
                    {city}
                  </button>
                ))}
              </div>
            )}
            {!connected && !demo && examples.length > 0 && (
              <button
                className="outline"
                onClick={() =>
                  update({
                    mode: "demo",
                    style: "",
                    from: "",
                    to: "",
                    third: "",
                  })
                }
              >
                See {examples.length} fictional stays with ratings
              </button>
            )}
          </div>
        )}
        {demo ? (
          <Examples key={params.toString()} list={examples} />
        ) : (
          <CardList
            key={params.toString()}
            list={matches}
            from={from}
            to={to}
          />
        )}
        <p className="m-caption">
          Images are illustrative. Check current details directly with the
          hotel. <Link to="/about">Sources & credits</Link>
        </p>
      </div>
    </main>
  );
}
export function HotelPage() {
  const { id } = useParams(),
    nav = useNavigate(),
    { remember } = useApp();
  const h = hotels.find((h) => h.id === id);
  const [entry, set] = useState(),
    [page, select] = useState(0),
    [real, display] = useState(null),
    [message, say] = useState("");
  const gallery = useRef();
  const viewer = useRef();
  const [zoom, setZoom] = useState(false);
  function moveTo(i) {
    const index = Math.max(0, Math.min(i, tiles.length - 1));
    gallery.current.scrollTo({
      left: index * gallery.current.clientWidth,
      behavior:
        viewer.current?.open ||
        matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "instant"
          : "smooth",
    });
    if (viewer.current?.open) select(index);
  }
  function onKey(e) {
    const next = {
      ArrowLeft: page - 1,
      ArrowRight: page + 1,
      Home: 0,
      End: tiles.length - 1,
    }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    moveTo(next);
  }
  const tiles = entry?.photo ? [-1, 0, 1, 2] : [0, 1, 2];
  const picture = (i) =>
    i === -1 ? (
      <div key={i} className="hotel-art m-personal">
        <img src={entry.photo} alt="Personal photo" />
        <span>Your photo</span>
      </div>
    ) : (
      <HotelArt key={i} hotel={h} index={i} />
    );
  useEffect(() => {
    if (h) {
      remember(id);
      reviewFor(id).then((value) => {
        set(value);
        if (value?.photo) select(0);
      });
    }
  }, [id]);
  if (!h) return <Link to="/">Browse hotels</Link>;
  async function lookup() {
    say("Looking for a matching photo…");
    try {
      const found = (await photos([h]))[id];
      if (!found) {
        say("No licensed match found. Try Google Maps for property photos.");
        return;
      }
      display(found);
      say("");
    } catch {
      say("Couldn’t reach Wikimedia. Check your connection and try again.");
    }
  }
  return (
    <main className="m-detail">
      <div className="m-cover">
        <div
          className="m-slides"
          role="region"
          aria-label="Hotel gallery"
          tabIndex={0}
          onKeyDown={onKey}
          key={tiles.length}
          ref={gallery}
          onScroll={(e) =>
            select(
              Math.round(
                e.currentTarget.scrollLeft / e.currentTarget.clientWidth,
              ),
            )
          }
        >
          {tiles.map(picture)}
        </div>
        <div className="m-float">
          <button className="m-round" aria-label="Back" onClick={() => nav(-1)}>
            <ArrowLeft size={21} />
          </button>
          <Share
            text={
              h.name +
              " · " +
              h.near +
              ", " +
              regions[h.region] +
              "\n" +
              maps(h)
            }
          />
          <Save h={h} />
        </div>
        <div className="m-indicator" aria-live="polite">
          {page + 1} / {tiles.length}
        </div>
      </div>
      <div className="m-pad stack">
        <dialog
          ref={viewer}
          className="m-viewer"
          aria-label="Enlarged gallery"
          onKeyDown={onKey}
        >
          <div className="row between">
            <button className="outline" onClick={() => viewer.current.close()}>
              Close
            </button>
            <button
              className="outline"
              onClick={() => setZoom(!zoom)}
              aria-pressed={zoom}
            >
              {zoom ? "Zoom out" : "Zoom in"}
            </button>
          </div>
          <div
            className="m-pan"
            tabIndex={0}
            role="region"
            aria-label="Image preview"
          >
            <div style={{ width: zoom ? "180%" : "100%" }}>
              {picture(tiles[page])}
            </div>
          </div>
          <div className="row between">
            <button
              className="outline"
              disabled={!page}
              onClick={() => moveTo(page - 1)}
            >
              Previous
            </button>
            <span aria-live="polite">
              {page + 1} of {tiles.length}
            </span>
            <button
              className="outline"
              disabled={page >= tiles.length - 1}
              onClick={() => moveTo(page + 1)}
            >
              Next
            </button>
          </div>
        </dialog>
        <div className="m-thumbs">
          {tiles.map((tile, i) => (
            <button
              key={tile}
              aria-label={"Image " + (i + 1)}
              aria-pressed={i === page}
              onClick={() => moveTo(i)}
            >
              {picture(tile)}
            </button>
          ))}
        </div>
        <button
          className="textlink"
          onClick={() => {
            setZoom(false);
            viewer.current.showModal();
          }}
        >
          <Image size={16} /> Enlarge gallery
        </button>
        <div>
          <p className="m-place">
            <MapPin size={15} />
            {h.near}, {regions[h.region]}
          </p>
          <h1>{h.name}</h1>
        </div>
        {entry?.stars && (
          <div className="row">
            <Star size={18} fill="#d99a31" color="#d99a31" />
            Your rating · {entry.stars}/5
          </div>
        )}
        <p className="m-sub">
          These AI illustrations show a style of stay. Check the hotel’s actual
          photos, current name and availability before travelling.
        </p>
        <a className="primary" href={maps(h)} rel="noreferrer">
          <MapPinned size={20} />
          Photos & reviews on Google Maps <ExternalLink size={16} />
        </a>
        {h.point && !real && (
          <button
            className="textlink"
            disabled={message.startsWith("Looking")}
            onClick={lookup}
          >
            <Camera size={17} />
            Check Wikimedia for a property photo
          </button>
        )}
        {real && (
          <figure>
            <img
              alt={h.name}
              src={real.url}
              referrerPolicy="no-referrer"
              onError={() => {
                display(null);
                say("Couldn’t load this photo.");
              }}
            />
            <figcaption>
              <a href={real.source}>{real.credit}</a> ·{" "}
              <a href={real.rights}>{real.license}</a>
            </figcaption>
          </figure>
        )}
        {message && <p role="status">{message}</p>}
        <FactPanel facts={h.facts} personal={entry?.facts} />
        <ReviewBlock entry={entry} hotel={h} />
        <div className="m-source">
          <span>Directory source</span>
          <a
            href={h.source || "https://www.geonames.org/" + h.id + "/"}
            className="textlink"
            rel="noreferrer"
          >
            {h.updated
              ? "GeoNames · " + h.updated
              : h.source.includes("wikivoyage")
                ? "Wikivoyage · 2016"
                : "Hotel website"}{" "}
            <ExternalLink size={14} />
          </a>
        </div>
        <Link className="outline" to="/book">
          {connected ? "Search account stays" : "Explore bookable demo stays"}{" "}
          <ArrowRight size={17} />
        </Link>
      </div>
    </main>
  );
}
function Compare({ list }) {
  const { reviews } = useApp();
  const [selected, choose] = useState(list.slice(0, 3).map((h) => h.id));
  const columns = selected
    .map((id) => list.find((h) => h.id === id))
    .filter(Boolean);
  return (
    <details className="comparison">
      <summary>Compare saved hotels</summary>
      <p>
        Choose up to three. Your notes take priority over historical details.
        Check current amenities with each hotel.
      </p>
      <div className="fact-options">
        {list.map((h) => (
          <button
            key={h.id}
            aria-pressed={selected.includes(h.id)}
            disabled={!selected.includes(h.id) && selected.length >= 3}
            onClick={() =>
              choose(
                selected.includes(h.id)
                  ? selected.filter((id) => id !== h.id)
                  : [...selected, h.id],
              )
            }
          >
            {h.name}
          </button>
        ))}
      </div>
      {columns.length > 0 && (
        <div className="compare-scroll">
          <table>
            <thead>
              <tr>
                <th>Feature</th>
                {columns.map((h) => (
                  <th key={h.id}>
                    <Link to={"/hotel/" + h.id}>{h.name}</Link>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {Object.entries({ stars: "My rating", ...facilities }).map(
                ([key, label]) => (
                  <tr key={key}>
                    <th scope="row">{label}</th>
                    {columns.map((h) => (
                      <td key={h.id}>
                        {key === "stars"
                          ? reviews[h.id]?.stars
                            ? reviews[h.id].stars + "/5"
                            : "Unrated"
                          : factsFor(h, reviews)[key] || "Unknown"}
                      </td>
                    ))}
                  </tr>
                ),
              )}
            </tbody>
          </table>
        </div>
      )}
    </details>
  );
}
export function Saved() {
  const { saved, reviews, recent } = useApp();
  const [params, set] = useSearchParams();
  const tab = params.get("tab") || "Saved";
  const ids =
    tab === "Saved"
      ? saved
      : tab === "Recent"
        ? recent
        : Object.keys(reviews).sort(
            (a, b) => reviews[b].date - reviews[a].date,
          );
  const list = ids.map((id) => hotels.find((h) => h.id === id)).filter(Boolean);
  return (
    <main className="m-pad stack">
      <p className="m-kicker">On this device</p>
      <h1>My collection</h1>
      <div className="m-chips">
        {["Saved", "Reviewed", "Recent"].map((s) => (
          <button
            key={s}
            aria-pressed={s === tab}
            onClick={() => set({ tab: s }, { replace: true })}
          >
            {s}
          </button>
        ))}
      </div>
      {tab === "Reviewed" &&
        ids
          .filter((id) => id.startsWith("demo-"))
          .map((id) => (
            <Link className="textlink" key={id} to={"/stay/" + id}>
              Demo stay · Your rating {reviews[id].stars}/5{" "}
              <ArrowRight size={15} />
            </Link>
          ))}
      {!ids.length && (
        <div className="m-empty">
          <Heart />
          <h3>Start your collection</h3>
          <p>Save a hotel with the heart, or add a review after your stay.</p>
          <Link className="primary" to="/">
            Explore India
          </Link>
        </div>
      )}
      {tab === "Saved" && list.length > 1 && (
        <Compare key={ids.join(",")} list={list} />
      )}
      <CardList key={tab} list={list} />
    </main>
  );
}
