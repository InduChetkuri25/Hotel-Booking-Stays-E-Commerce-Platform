import { FactPanel } from "./amenities";
import { findHotels } from "./guide";
import { useState, useEffect, lazy, Suspense } from "react";
import {
  Link,
  useNavigate,
  useSearchParams,
  useParams,
} from "react-router-dom";
import {
  MapPin,
  CalendarDays,
  UsersRound,
  Search,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ArrowRight,
  Minus,
  Plus,
  SlidersHorizontal,
  Bookmark,
  Map as MapIcon,
  List,
  Check,
  ArrowUpRight,
} from "lucide-react";
import {
  useApp,
  Page,
  Photo,
  Cards,
  Like,
  defaults,
  query,
  today,
  add,
  when,
  places,
  api,
  useLoad,
  Loading,
  kinds,
  comforts,
  Input,
  policy,
} from "./ui";
const Explorer = lazy(() => import("./map"));
function useFilters() {
  const [params, set] = useSearchParams();
  const values = { ...defaults(), ...Object.fromEntries(params) };
  for (const k of ["start", "end"])
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(values[k]) ||
      !Number.isFinite(Date.parse(values[k]))
    )
      values[k] = defaults()[k];
  return [values, (s) => set(query(s))];
}
export function SearchBar({ initial = defaults(), onSearch }) {
  const { t, lang } = useApp(),
    nav = useNavigate();
  const [s, set] = useState(initial),
    [open, show] = useState("");
  const change = (obj) => set({ ...s, ...obj });
  const guests = +s.adults + +s.children;
  return (
    <form
      className="search"
      onSubmit={(e) => {
        e.preventDefault();
        show("");
        onSearch ? onSearch(s) : nav("/search?" + query({ ...s, page: 1 }));
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") show("");
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) show("");
      }}
    >
      <div className="segment destination">
        <MapPin />
        <label>
          {t.where}
          <input
            autoComplete="off"
            value={s.city}
            onFocus={() => show("city")}
            onChange={(e) => {
              change({ city: e.target.value });
              show("city");
            }}
            placeholder={t.placeholder}
          />
        </label>
        {open === "city" && (
          <div className="drop">
            <small>{t.popular}</small>
            {places
              .filter(([city, state]) =>
                (city + " " + state)
                  .toLowerCase()
                  .includes(s.city.toLowerCase()),
              )
              .map(([city, state], i) => (
                <button
                  type="button"
                  key={city}
                  onClick={() => {
                    change({ city });
                    show("");
                  }}
                >
                  <MapPin size={17} />
                  {city}, {state}
                </button>
              ))}
            <button
              type="button"
              onClick={() => {
                change({ city: "" });
                show("");
              }}
            >
              All destinations
            </button>
          </div>
        )}
      </div>
      {["start", "end"].map((k) => (
        <div className="segment date" key={k}>
          <CalendarDays />
          <label>
            {t[k]}
            <span>{when(s[k])}</span>
            <input
              aria-label={t[k]}
              type="date"
              required
              min={k === "start" ? today() : add(s.start, 1)}
              max={k === "start" ? add(today(), 729) : add(s.start, 31)}
              value={s[k]}
              onFocus={() => show("")}
              onClick={(e) => e.currentTarget.showPicker?.()}
              onChange={(e) => {
                const d = e.target.value;
                if (d && d >= today() && d <= add(today(), 730))
                  change(
                    k === "start"
                      ? {
                          start: d,
                          ...(s.end <= d || s.end > add(d, 31)
                            ? { end: add(d, 1) }
                            : {}),
                        }
                      : { end: d },
                  );
              }}
            />
          </label>
        </div>
      ))}
      <div className="segment people">
        <UsersRound />
        <button
          type="button"
          aria-expanded={open === "people"}
          onClick={() => show(open === "people" ? "" : "people")}
        >
          {t.guests}
          <span>
            {guests} {guests === 1 && !lang ? "guest" : t.guest} · {s.rooms}{" "}
            {t.room}
            {s.rooms > 1 && !lang ? "s" : ""} <ChevronDown size={15} />
          </span>
        </button>
        {open === "people" && (
          <div className="drop">
            {["adults", "children", "rooms"].map((k, i) => (
              <div className="row between" key={k}>
                {["Adults", "Children", "Rooms"][i]}
                <div className="row">
                  <button
                    type="button"
                    disabled={s[k] <= (i === 1 ? 0 : 1)}
                    aria-label={"Fewer " + k}
                    onClick={() => change({ [k]: s[k] - 1 })}
                  >
                    <Minus size={16} />
                  </button>
                  {s[k]}
                  <button
                    type="button"
                    disabled={s[k] >= [60, 30, 10][i]}
                    aria-label={"More " + k}
                    onClick={() => change({ [k]: +s[k] + 1 })}
                  >
                    <Plus size={16} />
                  </button>
                </div>
              </div>
            ))}
            <button type="button" onClick={() => show("")}>
              Done
            </button>
          </div>
        )}
      </div>
      <button className="primary find">
        <Search size={20} />
        {t.search}
      </button>
    </form>
  );
}
export function Home() {
  const { t } = useApp(),
    [offset, move] = useState(0);
  const s = defaults();
  const [data, , error] = useLoad("/search?" + query(s));
  const recent = JSON.parse(localStorage.recent || "[]");
  const rows = Array.from({ length: 6 }, (_, i) => (i + offset) % 6);
  return (
    <main>
      <section className="hero">
        <div className="wrap">
          <div className="headline">
            <h1>
              {t.title} <em>{t.accent}</em>
            </h1>
            <p>{t.sub}</p>
          </div>
          <span className="caption">
            <MapPin size={15} />
            Munnar, Kerala
          </span>
          <SearchBar />
        </div>
      </section>
      <div className="wrap home">
        <section>
          <div className="row between">
            <h2>{t.popular}</h2>
            <div className="row arrows">
              {[-1, 1].map((d) => (
                <button
                  key={d}
                  aria-label={
                    d === 1 ? "Next destinations" : "Previous destinations"
                  }
                  className="circle"
                  onClick={() => move((offset + d + 6) % 6)}
                >
                  {d === 1 ? <ChevronRight /> : <ChevronLeft />}
                </button>
              ))}
            </div>
          </div>
          <div className="places">
            {rows.map((i) => (
              <Link
                key={i}
                to={"/search?" + query({ ...s, city: places[i][0] })}
              >
                <Photo index={i} place label={places[i][0]} />
                <div>
                  <h3>{places[i][0]}</h3>
                  <span>{places[i][1]}</span>
                </div>
                <ArrowUpRight size={19} />
              </Link>
            ))}
          </div>
        </section>
        {import.meta.env.MODE === "public-demo" && (
          <a className="atlas-banner" href="./app/">
            <MapPin />
            <div>
              <h3>Open the StayNest travel app</h3>
              <span>
                Compare hotels, check meals and views, and save trips on your
                laptop or phone.
              </span>
            </div>
            <ArrowRight />
          </a>
        )}
        <Link className="atlas-banner" to="/india">
          <MapPin />
          <div>
            <h3>Explore the India hotel directory</h3>
            <span>
              1000 hotels · 28 states & 8 union territories · Find a place
              halfway between two cities
            </span>
          </div>
          <ArrowRight />
        </Link>
        <section>
          <div className="row between">
            <h2>{t.featured}</h2>
            <Link className="textlink" to="/search">
              View all <ArrowRight size={17} />
            </Link>
          </div>
          {data ? (
            data.items.length ? (
              <Cards items={data.items} search={s} />
            ) : (
              <p>No stays available for tomorrow. Try another date.</p>
            )
          ) : (
            <Loading error={error} />
          )}
        </section>
        {recent.length > 0 && (
          <section>
            <h2>Recently viewed</h2>
            <div className="row">
              {recent.map((p) => (
                <Link className="outline" key={p.id} to={"/stay/" + p.id}>
                  {p.name}
                </Link>
              ))}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
function PlaceResults({ term }) {
  const q = term?.trim() || "";
  const link = query({ q });
  const list = findHotels({ q });
  const portable = import.meta.env.STAYNEST_ANDROID;
  const demo = import.meta.env.MODE === "public-demo";
  const title = (
    <>
      <MapPin size={17} />
      {list.length} directory listings · Views, Wi-Fi & meals{" "}
      <ArrowRight size={16} />
    </>
  );
  return (
    <div className="place-more">
      {demo && !portable ? (
        <a href={"./app/#/?" + link} className="textlink">
          {title}
        </a>
      ) : (
        <Link className="textlink" to={(portable ? "/?" : "/india?") + link}>
          {title}
        </Link>
      )}
      {q && list.length > 0 && (
        <div className="place-links">
          {list.slice(0, 4).map((h) => {
            const content = (
              <>
                {h.name}
                <small>
                  {h.near}
                  {h.facts?.view ? " · " + h.facts.view + " view" : ""}
                </small>
              </>
            );
            return demo && !portable ? (
              <a key={h.id} href={"./app/#/hotel/" + h.id}>
                {content}
              </a>
            ) : (
              <Link
                key={h.id}
                to={
                  portable ? "/hotel/" + h.id : "/india?" + query({ q: h.name })
                }
              >
                {content}
              </Link>
            );
          })}
        </div>
      )}
      {q && (
        <small>
          Directory listings are separate from bookable stays. Confirm details
          directly with each hotel.
        </small>
      )}
    </div>
  );
}
export function Results({ likes = false }) {
  const [s, set] = useFilters(),
    { user, t, run, toast } = useApp(),
    nav = useNavigate();
  const [filter, toggle] = useState(false),
    [map, view] = useState(false);
  const [data, , error] = useLoad(
    "/search?" + query({ ...s, ...(likes ? { likes: 1 } : {}) }),
  );
  const [saved, reload] = useLoad(user ? "/saved" : null);
  const update = (obj) => set({ ...s, page: 1, ...obj });
  return (
    <Page title={likes ? t.saved : s.city || t.results}>
      <SearchBar key={query(s)} initial={s} onSearch={update} />
      {!likes && <PlaceResults term={s.city} />}
      <div className="row between">
        <div className="row">
          <button className="outline" onClick={() => toggle(!filter)}>
            <SlidersHorizontal size={17} /> Filters
          </button>
          <button className="outline" onClick={() => view(!map)}>
            {map ? <List size={17} /> : <MapIcon size={17} />}
            {map ? "List" : "Map"}
          </button>
          <button
            className="textlink"
            onClick={() =>
              user
                ? run(async () => {
                    await api("/saved", s);
                    reload();
                    toast("Search saved");
                  })
                : nav("/login")
            }
          >
            <Bookmark size={17} /> Save search
          </button>
        </div>
        <select
          aria-label="Sort"
          value={s.sort || "recommended"}
          onChange={(e) => update({ sort: e.target.value })}
        >
          <option value="recommended">Recommended</option>
          <option value="low">Lowest price</option>
          <option value="high">Highest price</option>
          <option value="rating">Highest rating</option>
        </select>
      </div>
      {filter && (
        <section className="panel gridform">
          {Object.entries({
            kind: ["Property type", kinds],
            amenity: ["Amenity", comforts],
            policy: ["Cancellation", ["Flexible", "Strict"]],
            ...(import.meta.env.MODE !== "public-demo"
              ? {
                  localId: ["Local ID", ["Accepted"]],
                  couples: ["Unmarried couples", ["Accepted"]],
                  view: [
                    "Room view",
                    [
                      "Sea",
                      "Lake",
                      "Mountain",
                      "Garden",
                      "City",
                      "River",
                      "Forest",
                    ],
                  ],
                }
              : {}),
            accessible: ["Step-free access", [[1, "Required"]]],
            rating: ["Minimum rating", [1, 2, 3, 4, 5]],
          }).map(([k, [label, options]]) => (
            <Input
              key={k}
              label={label}
              options={[[k === "rating" ? 0 : "", "Any"], ...options]}
              value={s[k] || ""}
              onChange={(e) => update({ [k]: e.target.value })}
            />
          ))}
          {["min", "max"].map((k) => (
            <Input
              key={k}
              label={k + " INR / room / night"}
              type="number"
              min="0"
              value={s[k] || ""}
              onChange={(e) => update({ [k]: e.target.value })}
            />
          ))}
          <button className="outline" onClick={() => set(defaults())}>
            Clear all
          </button>
        </section>
      )}
      {saved?.length > 0 && (
        <details>
          <summary>Saved searches ({saved.length})</summary>
          {saved.map((row) => {
            const f = JSON.parse(row.filters);
            return (
              <div className="row" key={row.id}>
                <button onClick={() => set(f)}>
                  {f.city || "India"} · {f.start} – {f.end}
                </button>
                <button
                  className="textlink"
                  onClick={() =>
                    run(async () => {
                      await api("/saved", { remove: row.id });
                      reload();
                    })
                  }
                >
                  Remove
                </button>
              </div>
            );
          })}
        </details>
      )}
      {!data ? (
        <Loading error={error} />
      ) : data.items.length ? (
        <>
          <p>
            {data.count} stays · {when(s.start)} – {when(s.end)}
          </p>
          {map && (
            <Suspense fallback={<Loading />}>
              <Explorer key={query(s)} items={data.items} />
            </Suspense>
          )}
          <Cards
            items={
              likes
                ? data.items.filter((p) => user.likes.includes(p.id))
                : data.items
            }
            search={s}
          />
          {data.count > 6 && (
            <div className="row">
              {Array.from({ length: Math.ceil(data.count / 6) }, (_, i) => i)
                .filter(
                  (i) =>
                    i === 0 ||
                    i === Math.ceil(data.count / 6) - 1 ||
                    Math.abs(i + 1 - Number(s.page || 1)) <= 2,
                )
                .map((i) => (
                  <button
                    className="outline"
                    key={i}
                    aria-current={
                      Number(s.page || 1) === i + 1 ? "page" : undefined
                    }
                    onClick={() => update({ page: i + 1 })}
                  >
                    {i + 1}
                  </button>
                ))}
            </div>
          )}
        </>
      ) : (
        <p className="panel">
          {likes
            ? "No saved stays available for these dates."
            : "No available stays. Try fewer filters or different dates."}
        </p>
      )}
    </Page>
  );
}
function Calendar({ room, select }) {
  const [start, set] = useState(today()),
    [data, , error] = useLoad("/calendar/" + room + "?start=" + start);
  const cheapest = data
    ?.filter((n) => n.available)
    .sort((a, b) => a.rate - b.rate)[0];
  return (
    <details>
      <summary>Availability calendar</summary>
      <div className="row between">
        <button
          disabled={start <= today()}
          onClick={() => set(add(start, -28))}
        >
          ← Previous
        </button>
        INR per night
        <button
          disabled={add(start, 56) > add(today(), 730)}
          onClick={() => set(add(start, 28))}
        >
          Next →
        </button>
      </div>
      {cheapest && (
        <button className="textlink" onClick={() => select(cheapest.day)}>
          Lowest available night · {when(cheapest.day)} · ₹{cheapest.rate}{" "}
          before fees
        </button>
      )}
      {data ? (
        <div className="calendar">
          {data.map((n) => (
            <button
              key={n.day}
              disabled={!n.available}
              onClick={() => select(n.day)}
            >
              {when(n.day, { day: "numeric", month: "short" })}
              <br />
              {n.available ? "₹" + n.rate : "Full"}
            </button>
          ))}
        </div>
      ) : (
        <Loading error={error} />
      )}
    </details>
  );
}
export function Details({ children }) {
  const { id } = useParams(),
    [s, set] = useFilters(),
    nav = useNavigate(),
    { user, t, money, run, toast } = useApp();
  const [p, , error] = useLoad("/properties/" + id + "?" + query(s)),
    [image, pick] = useState(0);
  useEffect(() => {
    if (p)
      localStorage.recent = JSON.stringify(
        [
          { id, name: p.name },
          ...JSON.parse(localStorage.recent || "[]").filter((v) => v.id !== id),
        ].slice(0, 5),
      );
  }, [p]);
  if (!p)
    return (
      <Page>
        <Loading error={error} />
      </Page>
    );
  const pics = p.demo
    ? [p.photo, 6, 7, 8].map((index) => ({ index }))
    : p.images.length
      ? p.images
      : [{}];
  return (
    <Page title={p.name} aside={<Like p={p} />}>
      <p>
        {p.address} · {p.kind}{" "}
        {p.demo === 1 && <span className="badge">Demonstration property</span>}
      </p>
      <div className="gallery">
        <Photo {...pics[image]} label={p.name} />
        <div>
          {pics.map((v, i) => (
            <button
              key={i}
              aria-label={"Photo " + (i + 1)}
              onClick={() => pick(i)}
            >
              <Photo {...v} />
            </button>
          ))}
        </div>
      </div>
      <p>{p.description}</p>
      {p.facts && <FactPanel facts={p.facts} sampleScore={p.sampleScore} />}
      {!p.facts && (
        <div className="row">
          {p.amenities.map((a) => (
            <span className="badge" key={a}>
              <Check size={15} />
              {a}
            </span>
          ))}
          {p.accessible ? "Step-free access" : "Step-free access not confirmed"}
        </div>
      )}
      <p>
        {t.start} {p.arrival} · {t.end} {p.departure} IST · {p.policy} ·{" "}
        {policy(p.policy, s.start)}
      </p>
      <div className="row">
        <Link
          className="textlink"
          to={"/messages?property=" + (p.demo ? "" : p.id)}
        >
          {p.demo ? "Contact support" : "Message host"}
        </Link>
      </div>
      {p.terms && (
        <section className="panel stack">
          <h3>Guest policies</h3>
          <p>
            Local ID · {p.terms.local_id} · Unmarried couples ·{" "}
            {p.terms.couples}
          </p>
          <p>
            Room view · {p.terms.view_name} · Ask which room categories apply.
          </p>
          <small>
            Partner information reviewed {p.terms.reviewed.slice(0, 10)}
          </small>
        </section>
      )}
      <h2>Choose a room</h2>
      <SearchBar
        key={query(s)}
        initial={s}
        onSearch={(v) =>
          v.city !== s.city ? nav("/search?" + query(v)) : set(v)
        }
      />
      {p.rooms.map((r) => (
        <section className="panel" key={r.id}>
          <div className="row between">
            <div>
              <h3>{r.name}</h3>
              <p>
                Up to {r.capacity} guests per room · {r.available} available
              </p>
            </div>
            <div>
              <strong>{money(r.price.total)}</strong> · {s.rooms} room(s),{" "}
              {r.price.nights.length} nights incl. taxes
            </div>
            <button
              className="primary"
              disabled={r.available < s.rooms}
              onClick={() => {
                const path =
                  "/checkout/" + r.id + "?" + query({ ...s, property: id });
                nav(user ? path : "/login", { state: { next: path } });
              }}
            >
              {r.available < s.rooms ? "Unavailable" : t.book}
            </button>
          </div>
          <Calendar
            room={r.id}
            select={(day) => set({ ...s, start: day, end: add(day, 1) })}
          />
        </section>
      ))}
      {children}
      <h2>Reviews {p.rating > 0 && "· " + p.rating + " / 5"}</h2>
      {!!p.reviews.length && (
        <div className="panel stack">
          <h3>{p.reviews.length} completed simulated stay reviews</h3>
          {["cleanliness", "service", "value_rating"].map((field, i) => {
            const score =
              p.reviews.reduce((sum, r) => sum + r[field], 0) /
              p.reviews.length;
            return (
              <div key={field} className="row between">
                {["Cleanliness", "Service", "Value"][i]}{" "}
                <meter
                  min="0"
                  max="5"
                  value={score}
                  aria-label={["Cleanliness", "Service", "Value"][i]}
                />{" "}
                <strong>{score.toFixed(1)}/5</strong>
              </div>
            );
          })}
        </div>
      )}
      {p.reviews.length ? (
        p.reviews.map((r) => (
          <article className="panel" key={r.reservation_id}>
            <b>{r.name}</b> · Verified simulated stay · Cleanliness{" "}
            {r.cleanliness} · Service {r.service} · Value {r.value_rating}
            <p>{r.comment}</p>
            {r.response && <p>Host · {r.response}</p>}
            <button
              onClick={() =>
                run(async () => {
                  await api("/reviews/" + r.reservation_id + "/action", {
                    action: "report",
                  });
                  toast("Reported");
                })
              }
            >
              Report
            </button>
          </article>
        ))
      ) : (
        <p>No completed-stay reviews yet.</p>
      )}
      <h2>Location</h2>
      <Suspense fallback={<Loading />}>
        <Explorer items={[p]} />
      </Suspense>
    </Page>
  );
}
