import { lazy, Suspense, useEffect, useState, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  HashRouter,
  useNavigate,
  Link,
  NavLink,
  Route,
  Routes,
  useLocation,
  Navigate,
} from "react-router-dom";
import {
  Heart,
  Tag,
  BriefcaseBusiness,
  Globe,
  ChevronDown,
  UserRound,
  Compass,
  MapPin,
  Menu,
  X,
} from "lucide-react";
import { AppContext, useApp, api, Input, Loading, Page } from "./ui";
import { dictionary } from "./i18n";
import { Home, Results, Details } from "./discover";
import { Auth, Account, Messages, Offers } from "./account";
import { Checkout, Trips, Booking } from "./booking";
import "@fontsource-variable/dm-sans";
import "@fontsource-variable/newsreader";
import "@fontsource-variable/newsreader/wght-italic.css";
import "./style.css";
const demo = import.meta.env.MODE === "public-demo";
const Router = demo ? HashRouter : BrowserRouter;
const India = lazy(() => import("./india"));
const Manage = lazy(() => import("./manage"));
function Brand() {
  return (
    <Link to="/" className="brand" aria-label="StayNest home">
      <svg
        width="43"
        height="43"
        viewBox="0 0 44 44"
        fill="none"
        stroke="currentColor"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M3 21 19 6a4.4 4.4 0 0 1 6 0l16 15M8 22v5q0 11 14 12 14-1 14-12v-5M8 24c14 1 20 7 21 13M36 24q-9 0-14 4M10 31q6 1 10 7" />
        <circle cx="22" cy="18" r="4.1" fill="#d3993f" stroke="none" />
      </svg>
      StayNest
    </Link>
  );
}
function Header() {
  const { user, t, currency, setCurrency, lang, setLang, run, refresh } =
    useApp();
  const [open, show] = useState("");
  const loc = useLocation();
  useEffect(() => {
    show("");
    scrollTo(0, 0);
  }, [loc.pathname]);
  const nav = useNavigate();
  function switchRole(role) {
    run(async () => {
      await api("/demo/switch", { role });
      await refresh();
      nav(role === "CUSTOMER" ? "/" : "/manage");
      show("");
    });
  }
  const toggle = (k) => show(open === k ? "" : k);
  return (
    <header
      onKeyDown={(e) => e.key === "Escape" && show("")}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) show("");
      }}
    >
      <div className="wrap bar">
        <Brand />
        <nav className={open === "nav" ? "expanded" : ""}>
          {[
            ["/", Compass, t.explore],
            ["/india", MapPin, "India"],
            ["/trips", BriefcaseBusiness, t.trips],
            ["/wishlist", Heart, t.saved],
            ["/offers", Tag, t.offers],
          ].map(([path, Icon, label]) => (
            <NavLink key={path} to={path}>
              <Icon size={18} />
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="actions">
          <button
            aria-label="Language and currency"
            className="locale"
            onClick={() => toggle("lang")}
          >
            <Globe size={18} />
            {currency}
            <ChevronDown size={14} />
          </button>
          {open === "lang" && (
            <div className="drop">
              <Input
                label="Language"
                options={[
                  [0, "English"],
                  [1, "हिन्दी"],
                  [2, "తెలుగు"],
                ]}
                value={lang}
                onChange={(e) => setLang(+e.target.value)}
              />
              <Input
                label="Display currency"
                options={["INR", "USD", "EUR"]}
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
              />
              <small>Indicative conversions. Billing in INR.</small>
            </div>
          )}
          {user ? (
            <button className="primary sign" onClick={() => toggle("user")}>
              <UserRound size={17} />
              {user.name.split(" ")[0].slice(0, 12)} <ChevronDown size={14} />
            </button>
          ) : (
            <Link className="primary sign" to="/login">
              <UserRound size={17} />
              {t.login}
            </Link>
          )}
          {open === "user" && (
            <div className="drop">
              <Link to="/profile">{t.profile} & settings</Link>
              <Link to="/loyalty">{t.points}</Link>
              <Link to="/messages">
                {t.messages} & {t.support}
              </Link>
              {["ADMIN", "OWNER", "MANAGER"].includes(user.role) && (
                <Link to="/manage">Dashboard</Link>
              )}
              {demo ? (
                <>
                  <button
                    onClick={() => {
                      if (
                        confirm(
                          "Clear all simulated bookings and changes in this tab?",
                        )
                      ) {
                        sessionStorage.removeItem("staynest.demo.3");
                        location.hash = "/";
                        location.reload();
                      }
                    }}
                  >
                    Reset demo
                  </button>
                  <small>Try a different role</small>
                  {[
                    ["CUSTOMER", "Guest"],
                    ["OWNER", "Host"],
                    ["ADMIN", "Admin"],
                  ]
                    .filter(([role]) => role !== user.role)
                    .map(([role, name]) => (
                      <button key={role} onClick={() => switchRole(role)}>
                        View as {name}
                      </button>
                    ))}
                </>
              ) : (
                <button
                  onClick={() =>
                    run(async () => {
                      await api("/auth/logout", {});
                      await refresh();
                      show("");
                    })
                  }
                >
                  Sign out
                </button>
              )}
            </div>
          )}
          <button
            className="mobile"
            aria-label="Menu"
            onClick={() => toggle("nav")}
          >
            {open === "nav" ? <X /> : <Menu />}
          </button>
        </div>
      </div>
    </header>
  );
}
function Private({ children }) {
  const loc = useLocation(),
    { user } = useApp();
  return user ? (
    children
  ) : (
    <Navigate replace to="/login" state={{ next: loc.pathname + loc.search }} />
  );
}
function App() {
  const [user, setUser] = useState(undefined),
    [message, say] = useState(""),
    [lang, language] = useState(+localStorage.language || 0),
    [currency, display] = useState(localStorage.currency || "INR");
  const timer = useRef();
  function toast(text) {
    say(text);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => say(""), 5000);
  }
  async function run(fn) {
    try {
      return await fn();
    } catch (e) {
      toast(e.message);
    }
  }
  async function refresh() {
    setUser(await api("/me"));
  }
  useEffect(() => {
    refresh().catch((e) => {
      setUser(null);
      toast(e.message);
    });
  }, []);
  useEffect(() => {
    localStorage.language = lang;
    localStorage.currency = currency;
    document.documentElement.lang = ["en", "hi", "te"][lang];
  }, [lang, currency]);
  const money = (n) =>
    new Intl.NumberFormat(["en-IN", "hi-IN", "te-IN"][lang], {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    }).format(n / { INR: 1, USD: 85, EUR: 95 }[currency]);
  if (user === undefined) return <Loading />;
  return (
    <AppContext.Provider
      value={{
        t: dictionary(lang),
        lang,
        setLang: language,
        currency,
        setCurrency: display,
        money,
        user,
        refresh,
        run,
        toast,
      }}
    >
      {demo && (
        <div className="public-notice">
          Interactive demo · Use fictional details only · Changes saved in this
          tab
        </div>
      )}
      <Header />
      {user?.needsMfa && (
        <Link className="verify-note" to="/profile">
          Enable an authenticator in Profile for staff access →
        </Link>
      )}
      {user && !user.verified && !demo && (
        <Link className="verify-note" to="/profile">
          Check your email and enter your verification code in Profile →
        </Link>
      )}
      <Suspense fallback={<Loading />}>
        <Routes key={user?.id}>
          <Route path="/" element={<Home />} />
          <Route path="/india" element={<India />} />
          <Route path="/search" element={<Results />} />
          <Route path="/stay/:id" element={<Details />} />
          <Route
            path="/login"
            element={demo ? <Navigate to="/" replace /> : <Auth />}
          />
          <Route path="/offers" element={<Offers />} />
          {Object.entries({
            "/checkout/:id": <Checkout />,
            "/trips": <Trips />,
            "/trips/:id": <Booking />,
            "/wishlist": <Results likes />,
            "/manage": <Manage />,
            "/messages": <Messages />,
            "/profile": <Account />,
            "/loyalty": <Account loyalty />,
          }).map(([path, view]) => (
            <Route key={path} path={path} element={<Private>{view}</Private>} />
          ))}
          <Route
            path="*"
            element={
              <Page title="Page not found">
                <Link to="/">Return home</Link>
              </Page>
            }
          />
        </Routes>
      </Suspense>
      {message && (
        <button className="toast" role="alert" onClick={() => say("")}>
          {message} <X size={16} />
        </button>
      )}
      <footer>
        {!demo && (
          <a href="/mobile.html" className="textlink">
            Open travel app
          </a>
        )}
        <div className="wrap row between">
          <Brand />
          <Link to="/messages">Help & support</Link>
          {demo ? (
            <button
              onClick={() =>
                run(async () => {
                  await api("/demo/switch", { role: "OWNER" });
                  await refresh();
                  location.hash = "/manage";
                })
              }
            >
              View host dashboard
            </button>
          ) : (
            <Link to={user ? "/manage" : "/login?role=OWNER"}>
              List your property
            </Link>
          )}
          <span>Simulated payments · CHETKURI INDU</span>
        </div>
      </footer>
    </AppContext.Provider>
  );
}
createRoot(document.getElementById("root")).render(
  <Router>
    <App />
  </Router>,
);
