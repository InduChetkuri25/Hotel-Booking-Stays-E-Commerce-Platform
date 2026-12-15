import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Calculator, MapPin } from "lucide-react";
import { Input, add, today, defaults, useApp, query } from "../ui";
import { updateDevice, withDeviceLock } from "../deviceStore";
import { hotels, regions } from "../india.json";
import { Share, maps } from "./reviews";

const tasks = [
  "Confirm availability and total price",
  "Check ID and guest policies",
  "Confirm meals, Wi-Fi and room view",
  "Save directions and cancellation terms",
];
const key = "staynest.plan";
const money = (n) => "₹" + n.toLocaleString("en-IN");
export function Planner() {
  const { saved, run, toast } = useApp();
  const [plan, change] = useState(null);
  const [savedCopy, remember] = useState(null);
  useEffect(() => {
    run(async () => {
      const raw = await updateDevice(key);
      remember(raw);
      change(
        raw
          ? JSON.parse(raw)
          : {
              ...defaults(),
              hotel: "",
              rate: 2500,
              meals: 500,
              extras: 0,
              budget: 10000,
              done: [],
            },
      );
    });
  }, []);
  if (!plan) return <main className="m-pad">Opening your planner…</main>;
  const p = plan;
  const options = hotels.filter(
    (h) => saved.includes(h.id) || h.id === p.hotel,
  );
  const hotel = options.find((h) => h.id === p.hotel);
  const city = hotel?.near || regions[hotel?.region] || p.city.trim();
  const nights = (Date.parse(p.end) - Date.parse(p.start)) / 86400000;
  const rooms = nights * p.rooms * p.rate;
  const food = nights * p.adults * p.meals;
  const total = rooms + food + Number(p.extras);
  const remaining = p.budget - total;
  const valid =
    p.start >= today() &&
    nights > 0 &&
    nights <= 31 &&
    p.end <= add(today(), 730) &&
    p.rooms <= +p.adults &&
    p.rooms >= 1 &&
    p.rooms <= 10 &&
    p.adults >= 1 &&
    p.adults <= 60 &&
    ["rooms", "adults", "rate", "meals", "extras", "budget"].every(
      (k) =>
        p[k] !== "" &&
        Number.isInteger(+p[k]) &&
        +p[k] >= 0 &&
        +p[k] <= 10000000,
    );
  const bind = (name) => ({
    value: p[name],
    onChange: (e) => change({ ...p, [name]: e.target.value }),
  });
  const estimate = [
    hotel?.name,
    city || "StayNest trip",
    p.start + " to " + p.end,
    nights +
      " night(s) · " +
      p.rooms +
      " room(s) · " +
      p.adults +
      " traveller(s)",
    money(total) +
      " estimated · " +
      money(Math.ceil(total / p.adults)) +
      " each, rounded up",
    "Personal estimate only. No reservation.",
  ]
    .filter(Boolean)
    .join("\n");
  return (
    <main className="m-pad stack plan">
      <div>
        <p className="m-kicker">On this device</p>
        <h1>Trip planner</h1>
        <p>
          Compare your budget with a group estimate. Enter prices in rupees,
          including any taxes.
        </p>
      </div>
      <form
        className="plan-layout"
        onSubmit={(e) => {
          e.preventDefault();
          if (!valid) return;
          run(() =>
            withDeviceLock(async () => {
              const value = await updateDevice(key, (old) => {
                if ((old ?? null) !== savedCopy)
                  throw Error(
                    "Plan changed in another window. Reload before editing.",
                  );
                return JSON.stringify(p);
              });
              remember(value);
              toast("Plan saved on this device");
            }),
          );
        }}
      >
        <section className="panel stack">
          <Input
            label="Saved hotel"
            options={[
              ["", "Choose a destination yourself"],
              ...options.map((h) => [h.id, h.name]),
            ]}
            {...bind("hotel")}
          />
          {hotel ? (
            <a
              href={maps(hotel)}
              className="textlink"
              target="_blank"
              rel="noreferrer"
            >
              <MapPin size={16} />
              {city} · Directions
            </a>
          ) : (
            <Input
              label="Destination"
              placeholder="e.g. Udaipur"
              maxLength={90}
              required={false}
              {...bind("city")}
            />
          )}
          <div className="plan-fields">
            <Input
              label="Check-in"
              type="date"
              min={today()}
              max={add(today(), 729)}
              {...bind("start")}
            />
            <Input
              label="Check-out"
              type="date"
              min={p.start ? add(p.start, 1) : today()}
              max={add(today(), 730)}
              {...bind("end")}
            />
            {[
              ["adults", "Travellers", 1, 60],
              ["rooms", "Rooms", 1, 10],
              ["rate", "Room per night"],
              ["meals", "Meals per guest per night"],
              ["extras", "Travel & extras"],
              ["budget", "Group budget"],
            ].map(([field, label, min = 0, max = 10000000]) => (
              <Input
                key={field}
                label={label}
                type="number"
                min={min}
                max={max}
                inputMode="numeric"
                {...bind(field)}
              />
            ))}
          </div>
        </section>
        <section className="stack">
          {valid ? (
            <div className="panel stack plan-total" aria-live="polite">
              <div className="row">
                <Calculator size={18} />
                Estimate for {nights} {nights === 1 ? "night" : "nights"}
              </div>
              <h2>{money(total)} total</h2>
              <strong>
                {money(Math.ceil(total / p.adults))} each, rounded up
              </strong>
              <p>
                Rooms {money(rooms)} · Meals {money(food)} · Extras{" "}
                {money(+p.extras)}
              </p>
              <strong>
                {money(Math.abs(remaining))}{" "}
                {remaining >= 0 ? "left in budget" : "over budget"}
              </strong>
              <Share text={estimate}>Share estimate</Share>
            </div>
          ) : (
            <p role="alert" className="notice">
              Choose 1–31 future nights, at least one traveller per room and
              whole, non-negative amounts.
            </p>
          )}
          <div className="panel stack">
            <h3>
              Before you go · {p.done.length}/{tasks.length}
            </h3>
            {tasks.map((task, i) => (
              <label key={task} className="plan-task">
                <input
                  type="checkbox"
                  checked={p.done.includes(i)}
                  onChange={(e) =>
                    change({
                      ...p,
                      done: e.target.checked
                        ? [...p.done, i]
                        : p.done.filter((x) => x !== i),
                    })
                  }
                />
                {task}
              </label>
            ))}
            <button className="primary" disabled={!valid}>
              Save plan
            </button>
            {city && (
              <Link className="textlink" to={"/?" + query({ q: city })}>
                Explore {city}
              </Link>
            )}
          </div>
        </section>
      </form>
      <small>
        These are your own estimates. Saving replaces your previous plan on this
        device. Sharing includes dates, destination, selected hotel and costs.
        Your private checklist stays here.
      </small>
    </main>
  );
}
