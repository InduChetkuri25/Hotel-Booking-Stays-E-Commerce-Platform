import { Planner } from "./Planner";
import {
  withDeviceLock,
  resetKey,
  storedList,
  editList,
  eraseDevice,
  readList,
  updateDevice,
} from "../deviceStore";
import { useState, useEffect, useLayoutEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  HashRouter,
  Link,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useNavigationType,
  Navigate,
} from "react-router-dom";
import {
  Compass,
  Heart,
  BriefcaseBusiness,
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Download,
  UserRound,
  MessageSquare,
  Tag,
  FileText,
  Trash2,
  Star,
  Globe,
  BookOpen,
  ChevronRight,
} from "lucide-react";
import "@fontsource-variable/dm-sans";
import "@fontsource-variable/newsreader";
import "@fontsource-variable/newsreader/wght-italic.css";
import "../style.css";
import "./mobile.css";
import {
  AppContext,
  useApp,
  api,
  Input,
  Loading,
  useLoad,
  Cards,
  defaults,
  query,
} from "../ui";
import { dictionary } from "../i18n";
import { Results, Details } from "../discover";
import { Checkout, Trips, Booking } from "../booking";
import { Auth, Offers, Messages, Account } from "../account";
import { Explore, Saved, HotelPage } from "./directory";
import { DemoReviews, Editor } from "./reviews";
import { clearReviews, reviewIndex } from "./journal";

const connected = import.meta.env.MODE !== "public-demo";
const approvedOrigin = import.meta.env.VITE_STAYNEST_ORIGIN;
const accountLink =
  approvedOrigin && new URL(approvedOrigin).protocol === "https:"
    ? new URL("/mobile.html#/login", approvedOrigin).href
    : null;
function Book() {
  const s = defaults();
  const [data, , error] = useLoad("/search?" + query(s));
  return (
    <main className="m-pad stack">
      <p className="m-kicker">Booking simulator</p>
      <h1>{connected ? "Account stays" : "Try a stay"}</h1>
      {connected ? (
        <p>
          Search approved listings. Checkout is simulated and no money changes
          hands.
        </p>
      ) : (
        <p>
          Try these six highlights or browse all 168 fictional stays. No real
          payment or reservation is made.
        </p>
      )}
      <div className="row">
        {!connected && (
          <Link className="primary" to="/?mode=demo">
            All demo stays <ArrowRight size={17} />
          </Link>
        )}
        <Link className="outline" to="/search">
          <CalendarDays size={18} />
          Dates & guests
        </Link>
        <Link className="outline" to="/offers">
          <Tag size={17} />
          Offers
        </Link>
      </div>
      {data ? (
        data.items.length ? (
          <Cards items={data.items} search={s} />
        ) : (
          <p className="notice">
            No rooms listed for these dates. Try different dates or browse the
            directory.
          </p>
        )
      ) : (
        <Loading error={error} />
      )}
    </main>
  );
}
function Profile() {
  const { user, currency, setCurrency, run, refresh } = useApp();
  return (
    <main className="m-pad stack">
      <p className="m-kicker">On this device</p>
      <h1>My StayNest</h1>
      <div className="m-me">
        <div>{user?.name?.[0] || "G"}</div>
        <div>
          <h3>{user?.name || "Guest"}</h3>
          <p>
            {connected
              ? user
                ? user.email
                : "Sign in to see your trips across devices."
              : "Local traveller profile"}
          </p>
        </div>
      </div>
      {connected ? (
        user ? (
          <>
            {!user.verified && (
              <Link to="/profile" className="primary">
                Verify email
              </Link>
            )}
            {["ADMIN", "OWNER", "MANAGER"].includes(user.role) && (
              <a className="outline" href="/manage">
                Manage properties
              </a>
            )}
            <button
              className="outline"
              onClick={() =>
                run(async () => {
                  await api("/auth/logout", {});
                  await refresh();
                })
              }
            >
              Sign out
            </button>
          </>
        ) : (
          <Link className="primary" to="/login">
            Sign in or create an account
          </Link>
        )
      ) : (
        accountLink && (
          <a href={accountLink} className="primary" rel="noreferrer">
            Sign in to StayNest online
          </a>
        )
      )}
      <Install compact />
      <div className="m-menu">
        {[
          [CalendarDays, "Trip planner", "/plan"],
          [Star, "My reviews", "/saved?tab=Reviewed"],
          [
            Heart,
            connected ? "Account wishlist" : "Saved demo stays",
            "/wishlist",
          ],
          [
            UserRound,
            connected ? "Profile & security" : "Display name",
            "/profile",
          ],
          [Tag, connected ? "Points" : "Demo rewards", "/loyalty"],
          [
            MessageSquare,
            connected ? "Messages" : "Demo messages",
            "/messages",
          ],
          [BookOpen, "About & credits", "/about"],
        ].map(([Icon, name, path]) => (
          <Link key={path} to={path}>
            <Icon size={20} />
            {name}
            <ChevronRight size={17} />
          </Link>
        ))}
      </div>
      <Input
        label="Indicative currency · ₹85/USD · ₹95/EUR"
        value={currency}
        options={["INR", "USD", "EUR"]}
        onChange={(e) => setCurrency(e.target.value)}
      />
      <p className="m-sub">
        {connected
          ? "Account trips and marketplace wishlists are stored on the server. Directory notes, photos and favourites remain on this device."
          : "Your collection, reviews, photos and simulated trips stay on this device. Clearing app storage or uninstalling will erase them."}
      </p>
      <button
        className="textlink"
        onClick={() => {
          if (
            confirm(
              "Erase all local collections, photos, device reviews, plans and offline demo trips? Online account data is unaffected. This cannot be undone.",
            )
          )
            run(() =>
              withDeviceLock(async () => {
                await clearReviews();
                await eraseDevice();
                localStorage.setItem(resetKey, crypto.randomUUID());
                for (const key of [
                  "staynest.android.trips.1",
                  "seenHotels",
                  "savedHotels",
                  "currency",
                ])
                  localStorage.removeItem(key);
                for (const key of Object.keys(sessionStorage))
                  if (/^(cards|scroll)-/.test(key))
                    sessionStorage.removeItem(key);
                location.hash = "/";
                location.reload();
              }),
            );
        }}
      >
        <Trash2 size={17} />
        Clear my app data
      </button>
    </main>
  );
}
function About() {
  return (
    <main className="m-pad stack">
      <h1>StayNest</h1>
      <p>
        India travel directory · StayNest 1.2
        <br />
        By CHETKURI INDU
      </p>
      <h3>Hotel information</h3>
      <p>
        1,000 public directory entries. Names and locations can change. Verify
        details with the property. Listings include nearby towns where known.
        Style filters refer to the artwork.
      </p>
      <p>
        784 records are filtered and grouped from{" "}
        <a href="https://www.geonames.org/">GeoNames</a>, October 2026, under{" "}
        <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.
        209 listings adapted from the 2016 directory by{" "}
        <a href="https://en.wikivoyage.org/">Wikivoyage contributors</a> are
        shared under{" "}
        <a href="https://creativecommons.org/licenses/by-sa/3.0/">
          CC BY-SA 3.0
        </a>
        . Seven entries refer to hotel websites. Each listing links to its
        source.
      </p>
      <h3>Pictures & opinions</h3>
      <p>
        Illustrations are AI-generated and reused across related listings. Hotel
        artwork does not verify rooms or amenities. Wikimedia photos load only
        on request and link to their author and licence. Google Maps opens
        separately. These services receive your request when you use them.
      </p>
      <p>
        Reviews and photos you add stay on this device. Sharing sends the review
        text to the app you choose. Sample scores on fictional stays use only
        sample reviews.
      </p>
      <details>
        <summary>Software licences</summary>
        <Notices />
      </details>
    </main>
  );
}
function Notices() {
  const [text, set] = useState("");
  useEffect(() => {
    fetch("./NOTICE.txt")
      .then((r) => r.text())
      .then(set);
  }, []);
  return <pre style={{ whiteSpace: "pre-wrap", fontSize: 11 }}>{text}</pre>;
}
const tabs = [
  ["/", Compass, "Explore"],
  ["/saved", Heart, "Saved"],
  ["/book", CalendarDays, "Book"],
  ["/trips", BriefcaseBusiness, "Trips"],
  ["/me", UserRound, "Profile"],
];
const primary = tabs.map(([to]) => to);
let pendingInstall;
window.addEventListener("beforeinstallprompt", (e) => {
  if (!document.querySelector('link[rel="manifest"]')) return;
  e.preventDefault();
  pendingInstall = e;
});
function Install({ compact = false }) {
  const { toast } = useApp();
  const [installed, done] = useState(
    matchMedia("(display-mode: standalone)").matches,
  );
  useEffect(() => {
    const hide = () => done(true);
    window.addEventListener("appinstalled", hide);
    return () => window.removeEventListener("appinstalled", hide);
  }, []);
  if (!document.querySelector('link[rel="manifest"]') || installed) return null;
  return (
    <button
      className={compact ? "m-install-mobile outline" : "m-install"}
      onClick={async () => {
        if (!pendingInstall)
          return toast(
            "In Chrome or Edge, open the browser menu and choose Install StayNest or Install this site as an app.",
          );
        const request = pendingInstall;
        pendingInstall = null;
        await request.prompt();
      }}
    >
      <Download size={16} />
      Install app
    </button>
  );
}
function Tabs() {
  const { pathname: path } = useLocation();
  const current =
    path === "/" || path === "/india" || path.startsWith("/hotel/")
      ? "/"
      : path.startsWith("/trips")
        ? "/trips"
        : path.startsWith("/review/") || ["/saved", "/wishlist"].includes(path)
          ? "/saved"
          : ["/me", "/about", "/loyalty", "/messages", "/profile"].includes(
                path,
              )
            ? "/me"
            : "/book";
  return (
    <div className="m-tabs" role="navigation" aria-label="Main">
      <Link to="/" className="m-brand">
        <img width="34" height="34" src="./favicon.svg" alt="" />
        StayNest
      </Link>
      {tabs.map(([to, Icon, label]) => (
        <Link
          key={label}
          to={to}
          replace={primary.includes(path)}
          aria-current={current === to ? "page" : undefined}
        >
          <Icon size={22} />
          {label}
        </Link>
      ))}
      <Install />
    </div>
  );
}
function Navigation() {
  const { pathname: path, key } = useLocation(),
    nav = useNavigate(),
    kind = useNavigationType();
  useLayoutEffect(() => {
    if (kind === "POP" || kind === "PUSH" || path !== "/")
      scrollTo(
        0,
        kind === "POP" ? Number(sessionStorage.getItem("scroll-" + key)) : 0,
      );
    const save = () => sessionStorage.setItem("scroll-" + key, String(scrollY));
    window.addEventListener("scroll", save);
    return () => window.removeEventListener("scroll", save);
  }, [key]);
  if (
    primary.includes(path) ||
    path.startsWith("/hotel/") ||
    path.startsWith("/review/")
  )
    return null;
  return (
    <div className="m-top">
      <button className="m-round" aria-label="Back" onClick={() => nav(-1)}>
        <ArrowLeft size={20} />
      </button>
      <Link to="/">StayNest</Link>
    </div>
  );
}
function SignIn() {
  const { user } = useApp();
  const loc = useLocation();
  if (user) return <Navigate replace to={loc.state?.next || "/"} />;
  return <Auth />;
}
function App() {
  const route = useLocation();
  const [user, set] = useState(),
    [message, say] = useState(""),
    [error, fail] = useState("");
  const [saved, pin] = useState(() => storedList("savedHotels")),
    [recent, seen] = useState(() => storedList("seenHotels"));
  const [reviews, index] = useState({});
  const [currency, setCurrency] = useState(localStorage.currency || "INR");
  const timer = useRef();
  useEffect(() => {
    localStorage.currency = currency;
  }, [currency]);
  const money = (n) =>
    new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    }).format(n / { INR: 1, USD: 85, EUR: 95 }[currency]);
  async function refresh() {
    set(await api("/me"));
  }
  async function reindex() {
    index(await reviewIndex());
  }
  function toast(msg) {
    say(msg);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => say(""), 3400);
  }
  async function run(fn) {
    try {
      return await fn();
    } catch (e) {
      if (e.name !== "AbortError") toast(e.message);
    }
  }
  function remember(id) {
    return run(async () =>
      seen(
        await editList("seenHotels", (list) =>
          [id, ...list.filter((i) => i !== id)].slice(0, 24),
        ),
      ),
    );
  }
  function toggleSave(id) {
    return run(async () => {
      const list = await editList("savedHotels", (current) =>
        current.includes(id)
          ? current.filter((i) => i !== id)
          : [id, ...current],
      );
      pin(list);
      toast(
        list.includes(id)
          ? "Saved to your collection"
          : "Removed from saved hotels",
      );
    });
  }
  useEffect(() => {
    function sync(e) {
      if (e.key === resetKey || !e.key) location.reload();
      if (e.key === "savedHotels") pin(storedList(e.key));
      if (e.key === "seenHotels") seen(storedList(e.key));
    }
    run(async () => pin(readList(await updateDevice("savedHotels"))));
    run(async () => seen(readList(await updateDevice("seenHotels"))));
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  useEffect(() => {
    history.scrollRestoration = "manual";
    run(reindex);
    if (connected) {
      refresh().catch(() =>
        fail("Account server unavailable. Reconnect and reload."),
      );
    } else {
      // Browsing the guide should not initialise the entire booking database.
      const warm = () =>
        refresh().catch(() =>
          fail(
            "Booking simulator unavailable. Check your storage and reopen StayNest.",
          ),
        );
      const start = () => {
        clearTimeout(timer);
        window.removeEventListener("hashchange", start);
        warm();
      };
      const timer = setTimeout(start, location.hash.length > 3 ? 0 : 1500);
      window.addEventListener("hashchange", start);
      return () => {
        clearTimeout(timer);
        window.removeEventListener("hashchange", start);
      };
    }
  }, []);
  return (
    <AppContext.Provider
      value={{
        user,
        t: dictionary(0),
        lang: 0,
        currency,
        setCurrency,
        money,
        refresh,
        run,
        toast,
        reviews,
        saved,
        recent,
        toggleSave,
        remember,
        reindex,
      }}
    >
      <Tabs />
      <Navigation />
      <Routes key={connected ? user?.id || "public" : "device"}>
        {connected && (
          <Route path="/manage" element={<Navigate replace to="/me" />} />
        )}
        {connected && <Route path="/login" element={<SignIn />} />}
        <Route path="/" element={<Explore />} />
        <Route path="/india" element={<Explore />} />
        <Route path="/hotel/:id" element={<HotelPage />} />
        <Route path="/review/:id" element={<Editor />} />
        <Route path="/plan" element={<Planner />} />
        <Route path="/saved" element={<Saved />} />
        <Route path="/me" element={<Profile />} />
        <Route path="/about" element={<About />} />
        {Object.entries({
          "/book": <Book />,
          "/search": <Results />,
          "/wishlist": <Results likes />,
          "/stay/:id": <Details>{!connected && <DemoReviews />}</Details>,
          "/checkout/:id": <Checkout />,
          "/trips": <Trips />,
          "/trips/:id": <Booking />,
          "/offers": <Offers />,
          "/profile": <Account />,
          "/loyalty": <Account loyalty />,
          "/messages": <Messages />,
        }).map(([path, element]) => (
          <Route
            key={path}
            path={path}
            element={
              user ||
              (connected &&
                ["/search", "/book", "/stay/:id", "/offers"].includes(path)) ? (
                element
              ) : connected && user === null ? (
                <Auth returnTo={route.pathname + route.search} />
              ) : (
                <Loading error={error} />
              )
            }
          />
        ))}
        <Route path="*" element={<Navigate replace to="/" />} />
      </Routes>
      {message && (
        <button className="toast" role="alert" onClick={() => say("")}>
          {message}
        </button>
      )}
    </AppContext.Provider>
  );
}
createRoot(document.getElementById("root")).render(
  <HashRouter>
    <App />
  </HashRouter>,
);
