import { useState, useEffect } from "react";
import {
  Link,
  useParams,
  useSearchParams,
  useNavigate,
} from "react-router-dom";
import { CalendarCheck, Download } from "lucide-react";
import {
  api,
  useApp,
  Page,
  useLoad,
  Input,
  Loading,
  fields,
  Price,
  today,
  policy,
  add,
} from "./ui";
const held = (r) => ["HELD", "PAYMENT_PENDING"].includes(r.state);
export function Checkout() {
  const { id } = useParams(),
    [params] = useSearchParams(),
    nav = useNavigate();
  const { run, user, t } = useApp();
  const [s, update] = useState({ ...Object.fromEntries(params), room: id });
  const [price, set] = useState(),
    [error, fail] = useState(""),
    [busy, lock] = useState(false);
  const [trips] = useLoad("/trips");
  const overlap = trips?.find(
    (r) =>
      ["CONFIRMED", "CHECKED_IN"].includes(r.state) &&
      r.start_day < s.end &&
      r.end_day > s.start,
  );
  const [confirmed, confirmOverlap] = useState("");
  const conflict = overlap && confirmed !== overlap.id + s.start + s.end;
  const [p] = useLoad("/properties/" + s.property + "?" + params);
  useEffect(() => {
    let active = true;
    set(null);
    fail("");
    api("/quote", s)
      .then((v) => active && set(v))
      .catch((e) => active && fail(e.message));
    return () => {
      active = false;
    };
  }, [s]);
  function reserve() {
    lock(true);
    run(async () => {
      const r = await api("/holds", { ...s, expected: price.total });
      nav("/trips/" + r.id, { replace: true });
    }).finally(() => lock(false));
  }
  return (
    <Page narrow title="Booking summary">
      <section className="panel stack">
        <h2>{p?.name}</h2>
        <p>
          {p?.rooms.find((r) => r.id === id)?.name} · {s.start} – {s.end} ·{" "}
          {+s.adults + +s.children} {t.guest}
        </p>
        <p>
          {p?.demo ? "Demonstration property · " : ""}Simulated checkout only.
          No real reservation or charge.
        </p>
        <p>{p && policy(p.policy, s.start)}</p>
        <form
          className="gridform"
          onSubmit={(e) => {
            e.preventDefault();
            update({ ...s, ...fields(e) });
          }}
        >
          <Input label="Promo code" name="promo" required={false} />
          <Input
            type="number"
            min="0"
            max={user.wallet.balance}
            defaultValue="0"
            label={"Points · " + user.wallet.balance + " available"}
            name="points"
          />
          <button className="outline">Apply</button>
        </form>
        {price ? <Price price={price} /> : <Loading error={error} />}
        {overlap && (
          <div className="notice">
            <p>
              Dates overlap with {overlap.property} · {overlap.start_day} –{" "}
              {overlap.end_day}.
            </p>
            <label className="row">
              <input
                type="checkbox"
                checked={!conflict}
                onChange={(e) =>
                  confirmOverlap(
                    e.target.checked ? overlap.id + s.start + s.end : "",
                  )
                }
              />
              I need another stay for these dates
            </label>
          </div>
        )}
        <button
          disabled={!price || busy || conflict}
          className="primary"
          onClick={reserve}
        >
          Hold rooms & continue
        </button>
        <small>Rooms will be held for 10 minutes.</small>
      </section>
    </Page>
  );
}
export function Trips() {
  const { t, money } = useApp(),
    [data, , error] = useLoad("/trips"),
    [tab, set] = useState("Upcoming");
  const groups = {
    Upcoming: ["HELD", "PAYMENT_PENDING", "CONFIRMED", "CHECKED_IN"],
    Completed: ["CHECKED_OUT"],
    Cancelled: ["CANCELLED", "REFUNDED", "EXPIRED"],
  };
  const rows = data?.filter((r) => groups[tab].includes(r.state));
  return (
    <Page title={t.trips}>
      <div className="row">
        {Object.keys(groups).map((k) => (
          <button
            key={k}
            className={k === tab ? "primary" : "outline"}
            onClick={() => set(k)}
          >
            {k}
          </button>
        ))}
      </div>
      {rows ? (
        rows.length ? (
          rows.map((r) => (
            <Link
              className="panel row between"
              key={r.id}
              to={"/trips/" + r.id}
            >
              <div>
                <h3>{r.property}</h3>
                {r.start_day} – {r.end_day} · {r.room} · {money(r.total)}
              </div>
              <span className="badge">{r.state}</span>
            </Link>
          ))
        ) : (
          <p>
            No trips here yet.{" "}
            <Link className="textlink" to="/search">
              Explore stays
            </Link>
          </p>
        )
      ) : (
        <Loading error={error} />
      )}
    </Page>
  );
}
function Pay({ r, reload }) {
  const { user, refresh, run } = useApp(),
    [error, fail] = useState(""),
    [busy, lock] = useState(false);
  function pay(e) {
    e.preventDefault();
    const g = fields(e);
    lock(true);
    run(async () => {
      const v = await api("/trips/" + r.id + "/pay", g);
      fail(
        v.state === "CONFIRMED"
          ? ""
          : "Simulated payment failed. Choose success and retry before the hold expires.",
      );
      reload();
      await refresh();
    }).finally(() => lock(false));
  }
  useEffect(() => {
    const timer = setTimeout(
      reload,
      Math.max(0, Date.parse(r.expires) - Date.now()) + 500,
    );
    return () => clearTimeout(timer);
  }, [r.expires]);
  return (
    <form className="stack panel" onSubmit={pay}>
      <h2>Guest & billing details</h2>
      <p>Held until {new Date(r.expires).toLocaleTimeString()} local time</p>
      <Input name="name" label="Guest name" defaultValue={user.name} />
      <Input
        type="tel"
        name="phone"
        defaultValue={
          import.meta.env.MODE === "public-demo" ? "0000000000" : undefined
        }
        readOnly={import.meta.env.MODE === "public-demo"}
        label="Phone"
        pattern="[0-9+ ()\-]{7,20}"
      />
      <Input
        name="billing"
        label="Billing address"
        defaultValue={
          import.meta.env.MODE === "public-demo" ? "Demo address" : undefined
        }
        readOnly={import.meta.env.MODE === "public-demo"}
      />
      <Input
        name="method"
        label="Payment simulator"
        options={[
          ["success", "Simulate success"],
          ["failure", "Simulate failure"],
        ]}
      />
      {error && <p role="alert">{error}</p>}
      <button disabled={busy} className="primary">
        Simulate payment · ₹{r.total}
      </button>
    </form>
  );
}
function Modify({ r, reload }) {
  const [price, set] = useState(),
    { run, money } = useApp();
  return (
    <details>
      <summary>Modify booking</summary>
      <form
        className="stack"
        onChange={() => set(null)}
        onSubmit={(e) => {
          e.preventDefault();
          const values = fields(e);
          run(async () => {
            const v = await api("/trips/" + r.id + "/change", {
              ...values,
              apply: !!price,
              expected: price?.total,
            });
            if (price) {
              set(null);
              reload();
            } else set(v);
          });
        }}
      >
        <Input
          type="date"
          name="start"
          min={today()}
          defaultValue={r.start_day}
        />
        <Input
          type="date"
          name="end"
          min={add(today(), 1)}
          defaultValue={r.end_day}
        />
        {["adults", "children", "rooms"].map((k) => (
          <Input
            key={k}
            name={k}
            type="number"
            min={k === "children" ? 0 : 1}
            defaultValue={k === "rooms" ? r.quantity : r[k]}
          />
        ))}
        {price && (
          <>
            <Price price={price} />
            <p>Simulated adjustment · {money(price.total - r.total)}</p>
          </>
        )}
        <button className="primary">
          {price ? "Confirm change" : "Recalculate"}
        </button>
      </form>
    </details>
  );
}
function Document({ r, invoice }) {
  const name = invoice ? "Invoice" : "Voucher";
  const price = invoice?.breakdown ? JSON.parse(invoice.breakdown) : r.price;
  const text = [
    "StayNest · " + name,
    "SIMULATION ONLY — NOT VALID FOR TRAVEL",
    r.id,
    r.state,
    r.property,
    r.address,
    r.room + " × " + r.quantity,
    r.guest,
    r.start_day + " – " + r.end_day,
    invoice
      ? "Reference " + invoice.id + " · " + invoice.created
      : "Arrival " + r.arrival + " IST",
    ...["base", "extra", "discount", "points", "tax", "fee", "total"].map(
      (k) => k + " INR " + price[k],
    ),
    invoice ? "Transaction INR " + invoice.amount : "",
  ].join("\n");
  return (
    <a
      className="textlink"
      download={name + "-" + (invoice?.id || r.id) + ".txt"}
      href={"data:text/plain;charset=utf-8," + encodeURIComponent(text)}
    >
      <Download size={16} />
      {name} {invoice && "₹" + invoice.amount}
    </a>
  );
}
export function Booking() {
  const { id } = useParams(),
    [r, reload, error] = useLoad("/trips/" + id);
  const { run, refresh, money, t, toast } = useApp();
  if (!r)
    return (
      <Page>
        <Loading error={error} />
      </Page>
    );
  const pending = held(r);
  function cancel() {
    if (confirm("Cancel this " + (pending ? "hold" : "stay") + "?"))
      run(async () => {
        await api("/trips/" + id + "/cancel", {});
        reload();
        await refresh();
      });
  }
  return (
    <Page
      title={
        pending
          ? t.checkout
          : r.state === "CONFIRMED"
            ? "Booking confirmed"
            : r.state.replaceAll("_", " ")
      }
    >
      <p className="notice">
        {r.demo ? "Demo property · " : ""}Simulated payments only · Not valid
        for travel
      </p>
      <div className="columns">
        <section className="panel stack">
          <h2>{r.property}</h2>
          <p>
            {r.room} × {r.quantity} · {r.adults + r.children} guests
          </p>
          <p>
            {r.start_day} – {r.end_day} · {r.city}
          </p>
          <p>{policy(r.policy, r.start_day)}</p>
          <Price price={r.price} />
          <small>Booking ID · {id}</small>
          {!pending && (
            <div className="print-action">
              {navigator.userAgent.includes("StayNestAndroid/") ? (
                <a className="outline" href="staynest-print://receipt">
                  Print or save PDF
                </a>
              ) : (
                <button className="outline" onClick={() => window.print()}>
                  Print or save PDF
                </button>
              )}
            </div>
          )}
          <div className="row">
            {r.invoices.map((i) => (
              <Document key={i.id} r={r} invoice={i} />
            ))}
            {["CONFIRMED", "CHECKED_IN"].includes(r.state) && (
              <Document r={r} />
            )}
          </div>
          {r.refunds.map((f) => (
            <p key={f.id}>
              Refund · {f.status} · {money(f.amount)}
            </p>
          ))}
        </section>
        <div className="stack">
          {pending ? (
            <Pay r={r} reload={reload} />
          ) : (
            <section className="panel stack">
              <CalendarCheck size={28} />
              <b>
                {r.state} · {r.guest}
              </b>
              <p>
                {r.address} · Arrival {r.arrival} · Departure {r.departure} IST
              </p>
              <Link
                className="textlink"
                to={"/messages?property=" + (r.demo ? "" : r.property_id)}
              >
                {r.demo ? "Contact support" : "Message property"}
              </Link>
              {r.state === "CONFIRMED" &&
                r.policy === "Flexible" &&
                r.start_day >= add(today(), 2) && (
                  <Modify r={r} reload={reload} />
                )}
            </section>
          )}
          {(pending || r.state === "CONFIRMED") && (
            <button className="danger" onClick={cancel}>
              {pending
                ? "Release hold"
                : "Cancel booking · refund " + money(r.refundable)}
            </button>
          )}
          {r.state === "CHECKED_OUT" && (
            <form
              className="stack panel"
              onSubmit={(e) => {
                e.preventDefault();
                const v = fields(e);
                run(async () => {
                  await api("/reviews/" + id, v);
                  toast("Review saved");
                  reload();
                });
              }}
            >
              <h2>{r.review ? "Edit review" : "Review this stay"}</h2>
              {["cleanliness", "service", "value_rating"].map((k) => (
                <Input
                  key={k}
                  label={k.replace("_rating", "")}
                  name={k}
                  defaultValue={r.review?.[k]}
                  options={[5, 4, 3, 2, 1]}
                />
              ))}
              <Input
                type="textarea"
                label="Your review"
                name="comment"
                defaultValue={r.review?.comment}
              />
              <button className="primary">Save review</button>
            </form>
          )}
          <Link className="textlink" to="/trips">
            ← {t.trips}
          </Link>
        </div>
      </div>
    </Page>
  );
}
