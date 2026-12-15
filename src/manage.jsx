import { useState } from "react";
import { Link } from "react-router-dom";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
} from "recharts";
import {
  Page,
  Input,
  api,
  useApp,
  useLoad,
  Loading,
  kinds,
  comforts,
  fields,
  today,
  add,
} from "./ui";

function Form({ path, save, children, label = "Save", prepare = (x) => x }) {
  return (
    <form
      className="gridform"
      onSubmit={(e) => {
        e.preventDefault();
        save(path, prepare(fields(e), e.currentTarget));
      }}
    >
      {children}
      <button className="primary">{label}</button>
    </form>
  );
}
function Property({ p, save }) {
  return (
    <details className="panel">
      <summary>{p ? p.name + " · " + p.status : "+ Register property"}</summary>
      <Form
        path="/manage/properties"
        save={save}
        label="Send for approval"
        prepare={(v) => ({
          ...v,
          id: p?.id,
          amenities: v.amenities
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
        })}
      >
        <Input label="Property name" name="name" defaultValue={p?.name} />
        <Input name="city" defaultValue={p?.city} />
        <Input
          name="kind"
          label="Property type"
          options={kinds}
          defaultValue={p?.kind}
        />
        <Input name="address" defaultValue={p?.address} />
        <Input
          name="lat"
          type="number"
          min="-90"
          max="90"
          step="any"
          label="Latitude"
          defaultValue={p?.lat}
        />
        <Input
          name="lng"
          type="number"
          min="-180"
          max="180"
          step="any"
          label="Longitude"
          defaultValue={p?.lng}
        />
        <Input
          name="arrival"
          type="time"
          defaultValue={p?.arrival || "14:00"}
        />
        <Input
          name="departure"
          type="time"
          defaultValue={p?.departure || "11:00"}
        />
        <Input
          name="policy"
          options={["Flexible", "Strict"]}
          defaultValue={p?.policy}
        />
        <Input
          label="Local ID"
          name="local_id"
          options={["Unknown", "Accepted", "Not accepted"]}
          defaultValue={p?.evidence?.local_id}
        />
        <Input
          label="Unmarried couples"
          name="couples"
          options={["Unknown", "Accepted", "Not accepted"]}
          defaultValue={p?.evidence?.couples}
        />
        <Input
          label="Room view"
          name="view_name"
          options={[
            "Unknown",
            "Sea",
            "Lake",
            "Mountain",
            "Garden",
            "City",
            "River",
            "Forest",
          ]}
          defaultValue={p?.evidence?.view_name}
        />
        <Input
          label="Partner evidence reference"
          name="reference"
          defaultValue={p?.evidence?.reference}
          required={false}
          maxLength={120}
          placeholder="Internal reference only"
        />
        <small>
          Reference the authorised inventory, photo licences and dated terms.
          Keep personal documents outside StayNest.
        </small>
        <Input
          name="accessible"
          label="Step-free access"
          options={[
            [0, "No"],
            [1, "Yes"],
          ]}
          defaultValue={p?.accessible}
        />
        <Input
          type="textarea"
          name="description"
          defaultValue={p?.description}
        />
        <Input
          name="amenities"
          label="Amenities, comma separated"
          placeholder={comforts.join(", ")}
          defaultValue={p?.amenities.join(", ")}
          required={false}
        />
      </Form>
      {p && (
        <>
          <h3>Images</h3>
          <div className="row">
            {p.images.map((i) => (
              <button
                key={i.id}
                onClick={() => save("/manage/images/" + p.id, { remove: i.id })}
              >
                <img width="100" src={i.url} alt={p.name} />
                Remove
              </button>
            ))}
          </div>
          <Form
            path={"/manage/images/" + p.id}
            save={save}
            label="Upload for review"
            prepare={(_, form) => new FormData(form)}
          >
            <Input
              name="image"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              label="Photo up to 5 MB"
            />
          </Form>
          {p.status !== "ARCHIVED" && (
            <button
              className="danger mt-4"
              onClick={() =>
                confirm("Archive this listing?") &&
                save("/manage/properties", { ...p, archive: true })
              }
            >
              Archive
            </button>
          )}
        </>
      )}
    </details>
  );
}
function Room({ p, r, save }) {
  const [unit, set] = useState("");
  return (
    <details className="panel">
      <summary>
        {p.name} ·{" "}
        {r ? r.name + " · " + r.units.length + " units" : "+ New room category"}
      </summary>
      <Form
        path={"/manage/rooms/" + p.id}
        save={save}
        prepare={(v) => ({ ...v, room: r?.id })}
      >
        <Input name="name" label="Room category" defaultValue={r?.name} />
        {Object.entries({
          capacity: "Guests per room",
          rate: "Base INR / night",
          extra: "INR per guest above 2",
          units: "Physical rooms",
        }).map(([k, label]) => (
          <Input
            key={k}
            label={label}
            name={k}
            type="number"
            min={k === "extra" ? 0 : 1}
            defaultValue={k === "units" ? r?.units.length : r?.[k]}
            readOnly={!!r && k === "units"}
          />
        ))}
      </Form>
      {r && (
        <>
          <h3>Seasonal pricing & blocks</h3>
          <Form
            path={"/manage/calendar/" + r.id}
            save={save}
            prepare={(v) => ({ ...v, clear: v.action === "Clear" })}
          >
            <Input
              name="start"
              type="date"
              min={today()}
              defaultValue={today()}
            />
            <Input
              name="end"
              label="End (exclusive)"
              type="date"
              defaultValue={add(today(), 1)}
            />
            <Input
              name="unit"
              label="Operation"
              value={unit}
              onChange={(e) => set(e.target.value)}
              options={[
                ["", "Override rate"],
                ["all", "Block all · Business"],
                ...r.units.map((v) => [v.id, "Block " + v.label]),
              ]}
            />
            {!unit && (
              <Input
                name="rate"
                label="Override INR / night"
                type="number"
                min="1"
                defaultValue={r.rate}
              />
            )}
            <Input name="action" options={["Apply", "Clear"]} />
          </Form>
          <p>
            Standard weekend uplift 20%. Overrides replace the entire nightly
            rate.
          </p>
          {r.rates.map((v) => (
            <span className="badge" key={v.day}>
              {v.day} · ₹{v.rate}
            </span>
          ))}
          {r.blocks.map((v) => (
            <span className="badge" key={v.day + v.unit_id}>
              {v.day} · {v.label} blocked
            </span>
          ))}
        </>
      )}
    </details>
  );
}
function Subscription({ data: d, save }) {
  return (
    <>
      <h2>{d.plan} · Simulated monthly billing</h2>
      <p>
        Each selection starts a new 30-day period immediately. Switch to Starter
        to cancel. No real charges or automatic renewals.
      </p>
      <div className="cards">
        {Object.entries(d.plans).map(([k, amount]) => (
          <div className="panel stack" key={k}>
            <h3>{k}</h3>
            <b>₹{amount} / month</b>
            <p>
              {
                {
                  Starter: "One property",
                  Professional: "Multiple properties & payout reports",
                  Business: "All features, team & bulk blocks",
                }[k]
              }
            </p>
            <button
              className="outline"
              onClick={() => save("/manage/plan", { plan: k })}
            >
              {d.plan === k
                ? "Renew"
                : k === "Starter"
                  ? "Cancel paid plan"
                  : "Switch plan"}
            </button>
          </div>
        ))}
      </div>
      <h3>Billing history</h3>
      {d.history.map((h) => (
        <p key={h.id}>
          {h.plan} · ₹{h.amount} · {h.created.slice(0, 10)} –{" "}
          {h.expires.slice(0, 10)}
        </p>
      ))}
      <h3>Managers</h3>
      {d.team.map((m) => (
        <div className="row" key={m.id}>
          {m.email}
          <button
            className="outline"
            onClick={() =>
              save("/manage/team", { email: m.email, remove: true })
            }
          >
            Remove
          </button>
        </div>
      ))}
      {d.plan === "Business" && (
        <Form path="/manage/team" label="Invite manager" save={save}>
          <Input name="email" label="Verified customer email" type="email" />
        </Form>
      )}
    </>
  );
}
const money = (n) => "₹" + Number(n).toLocaleString("en-IN");
function Dashboard({ data: d, admin }) {
  const sold = d.trips.filter((r) =>
    ["CONFIRMED", "CHECKED_IN", "CHECKED_OUT"].includes(r.state),
  );
  const chart = d.properties.map((p) => ({
    name: p.name,
    INR: sold
      .filter((r) => r.property_id === p.id)
      .reduce((a, r) => a + r.total, 0),
  }));
  return (
    <>
      <div className="cards">
        {[
          ["Properties", d.properties.length],
          ["Booked stays", sold.length],
          ["Gross booked", money(chart.reduce((a, r) => a + r.INR, 0))],
        ].map(([k, v]) => (
          <div className="panel" key={k}>
            <p>{k}</p>
            <h2>{v}</h2>
          </div>
        ))}
      </div>
      {chart.length > 0 && (admin || d.plan !== "Starter") && (
        <section className="panel">
          <h3>Booked value by property · simulated</h3>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={chart}>
              <XAxis dataKey="name" />
              <YAxis />
              <Tooltip />
              <Bar dataKey="INR" fill="#105646" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </section>
      )}
      {!admin && (
        <>
          <h3>Payout report</h3>
          {d.payouts
            ? d.payouts.length
              ? d.payouts.map((r) => (
                  <p key={r.id}>
                    {r.end_day} · {r.name} · {money(r.total)} gross · simulated,
                    no funds transferred
                  </p>
                ))
              : "No completed stays."
            : "Upgrade to Professional for advanced reports."}
        </>
      )}
    </>
  );
}
function Ledger({ d }) {
  return (
    <>
      {d.trips.map((r) => {
        const payments = d.payments.filter((p) => p.reservation_id === r.id),
          refunds = d.refunds.filter((f) => f.reservation_id === r.id);
        const net =
          payments.reduce(
            (a, p) => a + (p.status === "FAILED" ? 0 : p.amount),
            0,
          ) - refunds.reduce((a, f) => a + f.amount, 0);
        return (
          <details className="panel" key={r.id}>
            <summary>
              {r.property} · {r.state} · Net {money(net)}{" "}
              {["CONFIRMED", "CHECKED_IN", "CHECKED_OUT"].includes(r.state) &&
              net !== r.total
                ? "⚠ Mismatch"
                : ""}
            </summary>
            {r.id}
            {payments.map((p) => (
              <p key={p.id}>
                {p.created} · {p.status} payment {money(p.amount)}
              </p>
            ))}
            {refunds.map((p) => (
              <p key={p.id}>
                {p.created} · {p.status} refund {money(p.amount)}
              </p>
            ))}
          </details>
        );
      })}
    </>
  );
}
export default function Manage() {
  const { user, run, toast } = useApp(),
    [d, reload, error] = useLoad("/manage"),
    [tab, set] = useState("Overview");
  const admin = user.role === "ADMIN";
  function save(path, body) {
    return run(async () => {
      await api(path, body);
      reload();
      toast("Saved");
    });
  }
  if (user.role === "CUSTOMER")
    return (
      <Page title="Host on StayNest">
        <Link className="textlink" to="/profile">
          Enable property ownership in your profile →
        </Link>
      </Page>
    );
  if (!d)
    return (
      <Page>
        <Loading error={error} />
      </Page>
    );
  const tabs = [
    "Overview",
    "Properties",
    ...(!admin ? ["Rooms & rates"] : []),
    "Reservations",
    "Promotions",
    "Reviews",
    ...(admin
      ? ["People", "Payments", "Audit log"]
      : user.role === "OWNER"
        ? ["Subscription"]
        : []),
  ];
  const empty =
    ["Properties", "Rooms & rates", "Reservations", "Reviews"].includes(tab) &&
    !(
      tab === "Reservations"
        ? d.trips
        : tab === "Reviews"
          ? d.reviews
          : d.properties
    ).length;
  return (
    <Page
      title={admin ? "Platform administration" : "Host dashboard"}
      aside={
        <Link to="/messages" className="outline">
          Messages & support
        </Link>
      }
    >
      <div className="row">
        {tabs.map((k) => (
          <button
            className={tab === k ? "primary" : "outline"}
            key={k}
            onClick={() => set(k)}
          >
            {k}
          </button>
        ))}
      </div>
      {empty && <p>No {tab.toLowerCase()} yet.</p>}
      {tab === "Overview" && <Dashboard data={d} admin={admin} />}
      {tab === "Properties" &&
        (!admin ? (
          <>
            <Property save={save} />
            {d.properties.map((p) => (
              <Property key={p.id} p={p} save={save} />
            ))}
          </>
        ) : (
          d.properties.map((p) => (
            <section className="panel stack" key={p.id}>
              <h3>
                {p.name} · {p.status}
              </h3>
              <p>
                {p.address} · {p.description}
              </p>
              <p>
                {p.rooms.length} room types · {p.amenities.join(", ")}
              </p>
              <div className="row">
                {p.images.map((i) => (
                  <img key={i.id} src={i.url} width="130" alt={p.name} />
                ))}
              </div>
              {p.evidence && (
                <p>
                  Reference · {p.evidence.reference || "Missing"} · Local ID{" "}
                  {p.evidence.local_id} · Unmarried couples {p.evidence.couples}{" "}
                  · View {p.evidence.view_name} · Last reviewed{" "}
                  {p.evidence.reviewed?.slice(0, 10) || "Pending"}
                </p>
              )}
              {p.status !== "ARCHIVED" && (
                <button
                  className="outline"
                  onClick={() => {
                    const approving = p.status !== "APPROVED";
                    const reviewed = !!(
                      approving &&
                      !p.demo &&
                      p.evidence?.reference
                    );
                    if (
                      reviewed &&
                      !confirm(
                        "Have you checked property authority, room inventory, licensed photos and current guest terms? Approval is valid for 90 days.",
                      )
                    )
                      return;
                    save("/admin/properties/" + p.id, {
                      reviewed,
                      status: approving ? "APPROVED" : "SUSPENDED",
                    });
                  }}
                >
                  {p.status === "APPROVED" ? "Suspend" : "Approve"}
                </button>
              )}
            </section>
          ))
        ))}
      {tab === "Rooms & rates" &&
        d.properties.map((p) => (
          <section className="stack" key={p.id}>
            <Room p={p} save={save} />
            {p.rooms.map((r) => (
              <Room key={r.id} p={p} r={r} save={save} />
            ))}
          </section>
        ))}
      {tab === "Reservations" &&
        d.trips.map((r) => (
          <section key={r.id} className="panel stack">
            <b>
              {r.property} · {r.room} × {r.quantity} · {r.state}
            </b>
            <p>
              {r.guest} {r.phone} · {r.start_day} – {r.end_day} ·{" "}
              {money(r.total)}
            </p>
            <small>{r.id}</small>
            <div className="row">
              {["CONFIRMED", "CHECKED_IN"].includes(r.state) && (
                <button
                  className="primary"
                  onClick={() =>
                    save("/manage/trips/" + r.id, {
                      state:
                        r.state === "CONFIRMED" ? "CHECKED_IN" : "CHECKED_OUT",
                    })
                  }
                >
                  {r.state === "CONFIRMED" ? "Check in" : "Check out"}
                </button>
              )}
              {admin &&
                ["CONFIRMED", "CANCELLED", "REFUNDED"].includes(r.state) && (
                  <button
                    className="danger"
                    onClick={() =>
                      confirm(
                        "Refund all remaining simulated funds and cancel?",
                      ) && save("/manage/trips/" + r.id, { state: "REFUNDED" })
                    }
                  >
                    Refund balance
                  </button>
                )}
            </div>
          </section>
        ))}
      {tab === "Promotions" && (
        <>
          <Form path="/manage/promos" save={save}>
            <Input
              name="property"
              options={[
                ...(admin ? [["", "Platform wide"]] : []),
                ...d.properties.map((p) => [p.id, p.name]),
              ]}
            />
            <Input name="code" />
            <Input name="percent" type="number" min="1" max="70" />
            <Input name="until" type="date" min={today()} />
          </Form>
          {d.promotions.map((p) => (
            <div className="panel row between" key={p.code}>
              {p.name || "All stays"} · {p.code} · {p.percent}% · {p.until_day}
              <button
                className="outline"
                onClick={() =>
                  save("/manage/promos", { code: p.code, toggle: true })
                }
              >
                {p.active ? "Disable" : "Enable"}
              </button>
            </div>
          ))}
        </>
      )}
      {tab === "Reviews" &&
        d.reviews.map((r) => (
          <section className="panel" key={r.reservation_id}>
            <b>
              {r.property} · {r.name} {r.reported ? "· Reported" : ""}
            </b>
            <p>{r.comment}</p>
            <p>{r.response}</p>
            {admin ? (
              <button
                className="outline"
                onClick={() =>
                  save("/reviews/" + r.reservation_id + "/action", {
                    visible: 1 - r.visible,
                  })
                }
              >
                {r.visible ? "Hide" : "Publish"}
              </button>
            ) : (
              <Form
                path={"/reviews/" + r.reservation_id + "/action"}
                prepare={(v) => ({ ...v, action: "reply" })}
                save={save}
              >
                <Input name="response" />
              </Form>
            )}
          </section>
        ))}
      {tab === "People" &&
        d.users.map((u) => (
          <div className="panel row between" key={u.id}>
            {u.name} · {u.email} · {u.role} ·{" "}
            {u.verified ? "Verified" : "Unverified"}
            {u.role !== "ADMIN" && u.name !== "Deleted user" && (
              <button
                className="outline"
                onClick={() => save("/admin/users/" + u.id, {})}
              >
                {u.disabled ? "Enable" : "Disable"}
              </button>
            )}
          </div>
        ))}
      {tab === "Payments" && <Ledger d={d} />}
      {tab === "Audit log" &&
        d.logs.map((l) => (
          <p key={l.id}>
            {l.created} · {l.actor || "CLI"} · {l.action} · {l.resource}
          </p>
        ))}
      {tab === "Subscription" && <Subscription data={d} save={save} />}
    </Page>
  );
}
