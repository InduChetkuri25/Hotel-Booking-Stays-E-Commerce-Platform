import { FactFilters, FactTags } from "./amenities";
import { nearMe } from "./places";
import { findHotels } from "./guide";
import { useState, useEffect, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import {
  MapPin,
  ExternalLink,
  ArrowRight,
  Route,
  Share2,
  Hotel,
  Camera,
} from "lucide-react";
import { Page, Input, useApp } from "./ui";
import { regions, hotels } from "./india.json";
import { km, photos } from "./commons";
import { cities, clean, sorted, tally } from "./regions.js";
import { HotelArt } from "./phone/art";
function Picture({ photo, hotel: h }) {
  const [broken, fail] = useState(false);
  return photo && !broken ? (
    <figure>
      <img
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => fail(true)}
        src={photo.url}
        alt={h.name}
      />
      <figcaption>
        <a href={photo.source} target="_blank" rel="noreferrer">
          {photo.credit}
        </a>{" "}
        ·{" "}
        <a href={photo.rights} target="_blank" rel="noreferrer">
          {photo.license}
        </a>
      </figcaption>
    </figure>
  ) : (
    <>
      {" "}
      <HotelArt hotel={h} />{" "}
      <div className="atlas-strip">
        <Hotel size={19} />
        {regions[h.region]}
      </div>
    </>
  );
}
const perPage = 12;
export default function India() {
  const [params, set] = useSearchParams();
  const { run, toast } = useApp();
  const [enabled, enable] = useState(false),
    [pictures, show] = useState({}),
    [status, report] = useState("");
  const region = params.get("region") || "",
    term = params.get("q") || "";
  const A = params.get("from"),
    B = params.get("to");
  const halfway = Object.hasOwn(cities, A) && Object.hasOwn(cities, B);
  function update(values) {
    const next = new URLSearchParams(params);
    if (values.page) scrollTo(0, 0);
    next.delete("page");
    for (const [k, v] of Object.entries(values))
      v ? next.set(k, v) : next.delete(k);
    set(next, { replace: true, preventScrollReset: true });
  }
  const matches = useMemo(() => {
    if (halfway && A === B) return [];
    const found = findHotels(Object.fromEntries(params));
    return halfway
      ? found
          .filter((h) => h.point)
          .map((h) => ({
            ...h,
            d: [km(cities[A], h.point), km(cities[B], h.point)],
          }))
          .sort((a, b) => Math.max(...a.d) - Math.max(...b.d))
      : found;
  }, [params, halfway, A, B]);
  const count = Math.ceil(matches.length / perPage);
  const page = Math.max(1, Math.min(count, parseInt(params.get("page")) || 1));
  const list = useMemo(
    () => matches.slice((page - 1) * perPage, page * perPage),
    [matches, page],
  );
  useEffect(() => {
    if (!enabled || !list.length) return;
    let live = true;
    report("Looking for licensed photos…");
    const timer = setTimeout(
      () =>
        photos(list)
          .then((p) => {
            if (live) {
              show(p);
              report(
                Object.keys(p).length
                  ? "Only matched, attributed photos are shown."
                  : "No verified photo matches on this page.",
              );
            }
          })
          .catch(() => {
            if (live)
              report(
                "Wikimedia is unavailable. Hotel details are still available.",
              );
          }),
      450,
    );
    return () => {
      clearTimeout(timer);
      live = false;
    };
  }, [list, enabled]);
  return (
    <Page
      title="India hotel directory"
      aside={
        <button
          className="outline"
          onClick={() =>
            run(async () => {
              await navigator.clipboard.writeText(location.href);
              toast("Search link copied");
            })
          }
        >
          <Share2 size={16} /> Share search
        </button>
      }
    >
      <div className="atlas-intro">
        <p>
          {hotels.length} places across 28 states and 8 union territories. These
          public records can be outdated. Check with each hotel for current
          details, rates and availability.
        </p>
        {import.meta.env.MODE === "public-demo" && (
          <a className="textlink" href={"./app/#/?" + params.toString()}>
            Open travel app with these filters <ArrowRight size={16} />
          </a>
        )}
        <details>
          <summary>Views, meals & amenities</summary>
          <FactFilters params={params} update={update} />
        </details>
        <div className="atlas-filters">
          <Input
            type="search"
            required={false}
            value={term}
            label="Hotel or place"
            placeholder="Try Mumbai or Taj"
            onChange={(e) => update({ q: e.target.value, nearby: "" })}
          />
          <Input
            label="State or union territory"
            value={region}
            options={[
              ["", "All of India"],
              ...sorted.map(([id, name]) => [
                id,
                name + " (" + tally[id].length + ")",
              ]),
            ]}
            onChange={(e) => update({ region: e.target.value })}
          />
          <button
            className={halfway ? "primary" : "outline"}
            aria-pressed={halfway}
            onClick={() =>
              update(
                halfway
                  ? { from: "", to: "" }
                  : { from: "Mumbai", to: "Delhi" },
              )
            }
          >
            <Route size={19} /> Meet halfway
          </button>
        </div>
        {nearMe(term) && (
          <Input
            label="Choose a nearby city"
            options={[
              ["", "Select your location"],
              ...Object.keys(cities).sort(),
            ]}
            value=""
            onChange={(e) => update({ q: e.target.value, nearby: "1" })}
          />
        )}
        {halfway && (
          <>
            <div className="atlas-filters">
              {[
                ["from", A, "First city"],
                ["to", B, "Second city"],
              ].map(([key, value, label]) => (
                <Input
                  key={key}
                  label={label}
                  options={Object.keys(cities)}
                  value={value}
                  onChange={(e) => update({ [key]: e.target.value })}
                />
              ))}
            </div>
            <p>
              {A === B
                ? "Pick two different cities to compare journeys."
                : "We rank hotels by the longer of the two journeys, shortest first. Distances are straight lines to approximate hotel coordinates. Road and rail routes may differ."}
            </p>
          </>
        )}
      </div>
      <div className="row between">
        <h2>
          {matches.length} {matches.length === 1 ? "listing" : "listings"}
        </h2>
        <button
          className="textlink"
          onClick={() => enable(!enabled)}
          aria-pressed={enabled}
        >
          <Camera size={18} />
          {enabled ? "Hide photos" : "Load photos from Wikimedia"}
        </button>
      </div>
      {enabled && <p role="status">{status}</p>}
      {!list.length && (
        <button className="outline" onClick={() => set({})}>
          Clear filters
        </button>
      )}
      <div className="atlas-grid">
        {list.map((h) => (
          <article key={h.id}>
            <Picture hotel={h} photo={enabled && pictures[h.id]} />
            <div className="atlas-body">
              <h3>{h.name}</h3>
              <p className="row">
                <MapPin size={15} />
                {h.near ? (h.point ? "Near " : "") + h.near : regions[h.region]}
              </p>
              <FactTags facts={h.facts} />
              {h.d && (
                <div className="balance">
                  {[A, B].map((c, i) => (
                    <div key={i}>
                      <span>
                        {c} · {Math.round(h.d[i])} km
                      </span>
                      <div
                        style={{
                          width: (100 * h.d[i]) / Math.max(...h.d, 1) + "%",
                        }}
                      />
                    </div>
                  ))}
                </div>
              )}
              <div className="row between">
                <a
                  href={h.source || "https://www.geonames.org/" + h.id + "/"}
                  target="_blank"
                  rel="noreferrer"
                  className="textlink"
                >
                  {h.updated
                    ? "GeoNames · " + h.updated.slice(0, 4)
                    : h.source.includes("wikivoyage")
                      ? "Wikivoyage · 2016"
                      : "Hotel website"}
                  <ExternalLink size={14} />
                </a>
                <a
                  href={
                    "https://www.google.com/maps/search/?api=1&query=" +
                    encodeURIComponent(
                      [h.name, h.near, regions[h.region], "India"].join(" "),
                    )
                  }
                  className="textlink"
                  target="_blank"
                  rel="noreferrer"
                >
                  Map <ArrowRight size={15} />
                </a>
              </div>
            </div>
          </article>
        ))}
      </div>
      {count > 1 && (
        <div className="row between">
          <button
            className="outline"
            disabled={page <= 1}
            onClick={() => update({ page: page - 1 })}
          >
            Previous
          </button>{" "}
          {page} / {count}{" "}
          <button
            className="outline"
            disabled={page >= count}
            onClick={() => update({ page: page + 1 })}
          >
            Next
          </button>
        </div>
      )}
      <p className="sources">
        Directory only · Filtered and grouped from{" "}
        <a href="https://www.geonames.org/" rel="noreferrer" target="_blank">
          GeoNames
        </a>{" "}
        (October 2026 snapshot,{" "}
        <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>),
        linked hotel websites and{" "}
        <a href="https://en.wikivoyage.org/">Wikivoyage contributors</a> (
        <a href="https://creativecommons.org/licenses/by-sa/3.0/">
          CC BY-SA 3.0
        </a>
        ). Photos load on request where Wikimedia provides matching coordinates
        and licensing.
      </p>
    </Page>
  );
}
