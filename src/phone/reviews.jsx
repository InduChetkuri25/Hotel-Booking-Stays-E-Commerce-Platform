import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Camera,
  Star,
  Share2,
  Check,
  Trash2,
  PenLine,
  Copy,
} from "lucide-react";
import { useApp, Input } from "../ui";
import { hotels, regions } from "../india.json";
import { reviewFor, saveReview, removeReview, photoData } from "./journal";
import { sampleById } from "./scenarios.js";
import { FactEditor } from "../amenities";
const samples = [
  [
    "The courtyard caught the morning sun. We ate breakfast by the pool and walked to the beach before lunch.",
    "I loved the quiet rooms upstairs. The last few steps up to the entrance were tricky with a suitcase.",
  ],
  [
    "We spent most of the afternoon in the shaded courtyard. Ask for a room away from the street if you sleep early.",
    "The hand-painted arches were my favourite detail. Our family made good use of the extra bed.",
  ],
  [
    "Clear mornings gave us the best mountain views. The reading nook was a lovely spot once the rain started.",
    "The cabin felt cosy at night. I would pack warm socks for the stone floors.",
  ],
  [
    "We watched boats slip past from the deck before breakfast. The jetty was a short walk from our room.",
    "Beautiful by the water. Bring mosquito repellent if you plan to sit outside at sunset.",
  ],
  [
    "We lingered over tea on the terrace until the lights came on across the lake.",
    "The courtyard was a cool retreat after sightseeing. Allow some extra time to walk through the old lanes.",
  ],
  [
    "The first walk through the tea fields was worth the early alarm. Our room overlooked the valley.",
    "The garden path got slippery after a shower. The view from the breakfast table made up for it.",
  ],
];
export const maps = (h) =>
  "https://www.google.com/maps/search/?api=1&query=" +
  encodeURIComponent([h.name, h.near, regions[h.region], "India"].join(", "));
export function Share({ text, children }) {
  const { run, toast } = useApp();
  const label = children || "Share hotel";
  const content = (
    <>
      <Share2 size={19} />
      {children}
    </>
  );
  if (navigator.userAgent.includes("StayNestAndroid/"))
    return (
      <a
        aria-label={label}
        href={"staynest-share://send?text=" + encodeURIComponent(text)}
        className="m-share"
      >
        {content}
      </a>
    );
  return (
    <button
      aria-label={label}
      className="m-share"
      onClick={() =>
        run(async () => {
          if (navigator.share) await navigator.share({ text });
          else {
            await navigator.clipboard.writeText(text);
            toast("Copied to clipboard");
          }
        })
      }
    >
      {content}
    </button>
  );
}
export function Stars({ value }) {
  return (
    <span className="m-stars" aria-label={value + " out of 5"}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} size={17} fill={value >= n ? "currentColor" : "none"} />
      ))}
    </span>
  );
}
export function ReviewBlock({ hotel, entry, example }) {
  const { run, toast } = useApp();
  const review = "/review/" + hotel.id;
  return (
    <section className="m-review">
      <div className="row between">
        <h2>Your review</h2>
        {entry && (
          <Link to={review} className="textlink">
            <PenLine size={16} /> Edit review
          </Link>
        )}
      </div>
      {entry ? (
        <div className="m-note">
          <div className="row between">
            <Stars value={entry.stars} />
            <small>
              {entry.group} · {new Date(entry.date).toLocaleDateString("en-IN")}
            </small>
          </div>
          {entry.photo && <img alt="Your hotel photo" src={entry.photo} />}
          <p>{entry.body}</p>
          <div className="row between">
            <Share
              text={
                hotel.name +
                " · " +
                entry.stars +
                "/5\n" +
                entry.body +
                (example
                  ? "\nStayNest · Fictional property"
                  : "\n" + maps(hotel))
              }
            >
              Share review
            </Share>
            <button
              onClick={() =>
                run(async () => {
                  await navigator.clipboard.writeText(entry.body);
                  toast("Review copied");
                })
              }
              className="textlink"
            >
              <Copy size={16} />
              Copy
            </button>
          </div>
        </div>
      ) : (
        <Link className="outline" to={review}>
          <PenLine size={17} />
          Write a review
        </Link>
      )}
      <small>Private on this device until you share it.</small>
      {example && (
        <>
          <h2>Sample reviews</h2>
          <p>Fictional examples for this demo stay.</p>
          {(
            sampleById.get(hotel.id).notes || samples[Number(hotel.id.slice(5))]
          ).map((body, i) => (
            <article key={body} className="m-note">
              <div className="row between">
                <b>{i ? "Family" : "Couple"} · Sample</b>
                <Stars value={sampleById.get(hotel.id).stars[i]} />
              </div>
              <p>{body}</p>
            </article>
          ))}
        </>
      )}
    </section>
  );
}
export function DemoReviews() {
  const { id } = useParams();
  const [entry, set] = useState();
  useEffect(() => {
    reviewFor(id).then(set);
  }, [id]);
  if (!sampleById.has(id)) return null;
  return (
    <ReviewBlock
      hotel={{ id, name: sampleById.get(id)?.name }}
      entry={entry}
      example
    />
  );
}
export function Editor() {
  const { id } = useParams(),
    nav = useNavigate(),
    { run, toast, reindex } = useApp();
  const [draft, set] = useState(null),
    [busy, lock] = useState(false),
    [warning, warn] = useState("");
  const h = hotels.find((h) => h.id === id);
  const name = h?.name || sampleById.get(id)?.name;
  useEffect(() => {
    run(async () =>
      set(
        (await reviewFor(id)) || {
          hotelId: id,
          stars: 0,
          group: "Solo",
          body: "",
          photo: "",
        },
      ),
    );
  }, [id]);
  if (!name) return <Link to="/">Explore hotels</Link>;
  if (!draft) return <p className="m-pad">Opening your review…</p>;
  function change(data) {
    set((d) => ({ ...d, ...data }));
    warn("");
  }
  function submit(remove = false) {
    if (!remove && (!draft.stars || draft.body.trim().length < 5)) {
      warn("Choose a star rating and write at least five characters.");
      return;
    }
    if (remove && !confirm("Delete your review and attached photo?")) return;
    lock(true);
    run(async () => {
      if (remove) await removeReview(id);
      else
        await saveReview({
          ...draft,
          body: draft.body.trim(),
          date: Date.now(),
        });
      await reindex();
      nav(-1);
      toast(remove ? "Review deleted" : "Review saved on this device");
    }).finally(() => lock(false));
  }
  return (
    <main className="m-pad m-editor stack">
      <button aria-label="Back" className="m-round" onClick={() => nav(-1)}>
        <ArrowLeft />
      </button>
      <div>
        <p className="m-kicker">
          {draft.date ? "Edit review" : "Write a review"}
        </p>
        <h1>{name}</h1>
      </div>
      <div className="m-rating">
        <b>How was your stay?</b>
        <div className="row">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              aria-label={n + (n === 1 ? " star" : " stars")}
              aria-pressed={draft.stars === n}
              onClick={() => change({ stars: n })}
            >
              <Star
                size={34}
                fill={draft.stars >= n ? "currentColor" : "none"}
              />
            </button>
          ))}
        </div>
        <span>
          {
            ["Tap a star", "Poor", "Fair", "Good", "Very good", "Excellent"][
              draft.stars
            ]
          }
        </span>
      </div>
      <Input
        label="Trip type"
        options={["Solo", "Couple", "Family", "Friends", "Work"]}
        value={draft.group}
        onChange={(e) => change({ group: e.target.value })}
      />
      <Input
        label="Your experience"
        type="textarea"
        rows={5}
        placeholder="What would you tell another traveller?"
        value={draft.body}
        maxLength={1200}
        onChange={(e) => change({ body: e.target.value })}
      />
      {h && (
        <FactEditor
          facts={draft.facts}
          onChange={(facts) => change({ facts })}
        />
      )}
      {draft.photo ? (
        <>
          <img src={draft.photo} alt="Review attachment" />
          <button className="textlink" onClick={() => change({ photo: "" })}>
            Remove photo
          </button>
        </>
      ) : (
        <label className="outline">
          <Camera size={18} /> Add a photo
          <input
            className="sr-only"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              lock(true);
              run(async () => change({ photo: await photoData(file) })).finally(
                () => lock(false),
              );
            }}
          />
        </label>
      )}
      <small>
        Saved privately on this device. You can share your review text after
        saving.
      </small>
      {warning && <p role="alert">{warning}</p>}
      <button className="primary" disabled={busy} onClick={() => submit()}>
        <Check size={20} />
        Save review
      </button>
      {draft.date && (
        <button
          className="textlink"
          disabled={busy}
          onClick={() => submit(true)}
        >
          <Trash2 size={16} />
          Delete review
        </button>
      )}
    </main>
  );
}
