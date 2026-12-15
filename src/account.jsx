import { useEffect, useState } from "react";
import {
  Link,
  useLocation,
  useNavigate,
  useSearchParams,
} from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { io } from "socket.io-client";
import { api, useApp, Page, useLoad, Input, Loading, fields, when } from "./ui";
import { Security, OtherSignIn } from "./security";
export function Auth({ returnTo }) {
  const [challenge, ask] = useState("");
  const [params] = useSearchParams(),
    nav = useNavigate(),
    loc = useLocation();
  const [mode, set] = useState(params.has("role") ? "register" : "login");
  const { t, refresh, run, toast } = useApp();
  const title = {
    login: t.login,
    register: "Create account",
    reset: "Reset password",
    send: "Forgot password",
  }[mode];
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(
      z.object({
        ...(mode !== "reset" && { email: z.email() }),
        ...(mode !== "send" && { password: z.string().min(10).max(128) }),
        ...(mode === "register" && {
          name: z.string().trim().min(1),
          role: z.string(),
        }),
        ...(mode === "reset" && { code: z.string().min(1) }),
      }),
    ),
  });
  async function complete(result, role) {
    if (result.mfaRequired) {
      ask(result.challenge);
      return;
    }
    await refresh();
    nav(returnTo || loc.state?.next || (role === "OWNER" ? "/manage" : "/"), {
      replace: true,
    });
  }
  function submit(values) {
    return run(async () => {
      if (mode === "send") {
        await api("/auth/send", values);
        set("reset");
        toast("If registered, check your email for a code.");
        return;
      }
      if (mode === "reset") {
        await api("/auth/code", values);
        set("login");
        toast("Password changed");
        return;
      }
      await complete(await api("/auth/" + mode, values), values.role);
      if (mode === "register")
        toast("Check your inbox and enter your verification code in Profile.");
    });
  }
  if (challenge)
    return (
      <Page narrow title="Verify your sign-in">
        <form
          className="stack panel"
          onSubmit={(e) => {
            e.preventDefault();
            const { otp } = fields(e);
            run(async () =>
              complete(await api("/auth/factor", { otp, challenge })),
            );
          }}
        >
          <Input
            name="otp"
            label="Authenticator or recovery code"
            autoComplete="one-time-code"
            maxLength={32}
          />
          <button className="primary">Verify and sign in</button>
          <button type="button" onClick={() => ask("")}>
            Start again
          </button>
        </form>
      </Page>
    );
  return (
    <Page narrow title={title}>
      <form className="panel stack" onSubmit={handleSubmit(submit)}>
        {mode === "register" && (
          <>
            <label>
              Full name
              <input {...register("name")} />
            </label>
            <label>
              Account type
              <select
                {...register("role")}
                defaultValue={params.get("role") || "CUSTOMER"}
              >
                <option value="CUSTOMER">Customer</option>
                <option value="OWNER">Property owner</option>
              </select>
            </label>
          </>
        )}
        {mode === "reset" ? (
          <label>
            Reset code
            <input {...register("code")} />
          </label>
        ) : (
          <label>
            Email
            <input autoComplete="email" type="email" {...register("email")} />
          </label>
        )}
        {mode !== "send" && (
          <label>
            Password
            <input
              autoComplete={
                mode === "login" ? "current-password" : "new-password"
              }
              type="password"
              placeholder="At least 10 characters"
              {...register("password")}
            />
          </label>
        )}
        {Object.entries(errors).map(([k, v]) => (
          <p key={k} role="alert">
            {k} · {v.message}
          </p>
        ))}
        <button disabled={isSubmitting} className="primary">
          {mode === "send" ? "Send reset code" : title}
        </button>
        {mode === "login" && <OtherSignIn onResult={complete} />}
        {mode === "login" && (
          <button type="button" onClick={() => set("send")}>
            Forgot password?
          </button>
        )}
        <button
          type="button"
          className="textlink"
          onClick={() => set(mode === "login" ? "register" : "login")}
        >
          {mode === "login" ? "Create account" : t.login}
        </button>
      </form>
    </Page>
  );
}
export function Account({ loyalty }) {
  const { user: u, run, refresh, toast, t } = useApp(),
    [data, reload, error] = useLoad("/account");
  const w = u.wallet;
  function submit(path) {
    return (e) => {
      e.preventDefault();
      const body = fields(e);
      run(async () => {
        await api(path, body);
        await refresh();
        toast("Saved");
      });
    };
  }
  return (
    <Page narrow title={loyalty ? t.points : t.profile}>
      {!loyalty && (
        <>
          <div className="panel stack">
            <p>
              {u.email} · {u.role} ·{" "}
              {u.verified ? "Verified" : "Verification pending"}
            </p>
            {!u.verified && (
              <form className="stack" onSubmit={submit("/auth/code")}>
                <Input name="code" label="Email verification code" />
                <button className="primary">Verify email</button>
                <button
                  type="button"
                  onClick={() =>
                    run(async () => {
                      await api("/auth/send", { purpose: "verify" });
                      toast("Code sent");
                    })
                  }
                >
                  Resend code
                </button>
              </form>
            )}
            <form className="stack" onSubmit={submit("/account")}>
              <input name="action" type="hidden" value="name" />
              <Input name="name" label="Display name" defaultValue={u.name} />
              <button className="outline">Save profile</button>
            </form>
            {import.meta.env.MODE !== "public-demo" &&
              u.role === "CUSTOMER" && (
                <button
                  className="textlink"
                  onClick={() =>
                    run(async () => {
                      await api("/owner", {});
                      await refresh();
                    })
                  }
                >
                  Become a property owner
                </button>
              )}
          </div>
          {import.meta.env.MODE !== "public-demo" && !!u.verified && (
            <Security settings={data?.security} reload={reload} />
          )}
          <h2>Notifications</h2>
          {data?.invites.map((i) => (
            <div key={i.owner_id} className="row">
              Manage properties for {i.name}?
              {[true, false].map((accept) => (
                <button
                  key={String(accept)}
                  className="outline"
                  onClick={() =>
                    run(async () => {
                      await api("/invites", { owner: i.owner_id, accept });
                      reload();
                      await refresh();
                    })
                  }
                >
                  {accept ? "Accept" : "Decline"}
                </button>
              ))}
            </div>
          ))}
          {data?.notices.map((n) => (
            <p key={n.id}>{n.body}</p>
          ))}
          {!data?.notices.length && <p>No notifications yet.</p>}
        </>
      )}
      <div className="panel">
        <h2>
          {w.tier} · {w.balance} points
        </h2>
        <p>
          Earn 1 point per ₹{w.rules.earn} after checkout. Redeem 1 point per
          rupee up to {w.rules.cap}%. Credits last {w.rules.days} days.
        </p>
        <p>Lifetime points · {w.earned} · Silver at 500 · Gold at 2,000</p>
        {data ? (
          data.transactions.map((v) => (
            <p key={v.id}>
              {when(v.created)} · {v.reason} · {v.points}{" "}
              {v.expires && " · Expires " + v.expires.slice(0, 10)}
            </p>
          ))
        ) : (
          <Loading error={error} />
        )}
      </div>
      {import.meta.env.MODE !== "public-demo" && !loyalty && (
        <>
          <h2>Settings</h2>
          <button
            className="outline"
            onClick={() =>
              run(async () => {
                await api("/account/sessions/others", {});
                reload();
                toast("Signed out on other devices");
              })
            }
          >
            Sign out on other devices
          </button>
          <button
            className="outline"
            onClick={() =>
              run(async () => {
                const copy = await api("/account/export");
                const url = URL.createObjectURL(
                  new Blob([JSON.stringify(copy, null, 2)], {
                    type: "application/json",
                  }),
                );
                const link = document.createElement("a");
                link.href = url;
                link.download = "StayNest-account.json";
                link.click();
                setTimeout(() => URL.revokeObjectURL(url), 30000);
              })
            }
          >
            Download account and trip data
          </button>
          <small>
            Contains your profile, trips, wishlist and reviews. Keep this file
            private.
          </small>
          <button
            className="outline"
            onClick={() =>
              run(async () => {
                await api("/account", { action: "logoutAll" });
                await refresh();
              })
            }
          >
            Sign out of all sessions ({data?.sessions.length})
          </button>
          <details>
            <summary>Delete account</summary>
            <form className="stack panel" onSubmit={submit("/account")}>
              <p>
                This permanently removes your account and anonymizes your
                booking history.
              </p>
              <input type="hidden" name="action" value="delete" />
              <Input type="password" name="password" label="Confirm password" />
              {data?.security?.mfa && (
                <Input
                  name="otp"
                  label="Authenticator or recovery code"
                  autoComplete="one-time-code"
                />
              )}
              <button className="danger">Delete permanently</button>
            </form>
          </details>
        </>
      )}
    </Page>
  );
}
export function Messages() {
  const [params, set] = useSearchParams(),
    { user, run, t } = useApp();
  const key = params.get("thread"),
    property = params.get("property");
  const [list, reload, error] = useLoad("/threads"),
    [chat, update, issue] = useLoad(key ? "/threads/" + key : null);
  useEffect(() => {
    if (import.meta.env.MODE === "public-demo") return;
    const socket = io();
    socket.on("inbox", () => {
      reload();
      update();
    });
    return () => socket.close();
  }, []);
  function send(e) {
    e.preventDefault();
    const body = fields(e),
      form = e.currentTarget;
    run(async () => {
      const r = await api(key ? "/threads/" + key : "/threads", {
        ...body,
        property,
      });
      form.reset();
      if (!key) set({ thread: r.id });
      reload();
      update();
    });
  }
  return (
    <Page
      title={t.messages}
      aside={
        <button className="primary" onClick={() => set({})}>
          New support ticket
        </button>
      }
    >
      <div className="columns">
        <aside className="stack">
          {list ? (
            list.length ? (
              list.map((c) => (
                <button
                  className={"panel left " + (c.id === key ? "selected" : "")}
                  key={c.id}
                  onClick={() => set({ thread: c.id })}
                >
                  <b>{c.subject}</b>
                  <p>{c.property || "Support · " + c.status}</p>
                </button>
              ))
            ) : (
              "No conversations yet."
            )
          ) : (
            <Loading error={error} />
          )}
        </aside>
        <section className="panel stack">
          <h2>
            {key
              ? chat?.subject
              : property
                ? "Message property"
                : "Contact support"}
          </h2>
          {key && !chat && <Loading error={issue} />}
          {chat?.messages.map((m) => (
            <div key={m.id} className="bubble">
              <b>{m.name}</b> · {new Date(m.created).toLocaleString()}
              <p>{m.body}</p>
            </div>
          ))}
          {chat?.status && ["SUPPORT", "ADMIN"].includes(user.role) && (
            <button
              className="outline"
              onClick={() =>
                run(async () => {
                  await api("/threads/" + key, {
                    status: chat.status === "OPEN" ? "CLOSED" : "OPEN",
                  });
                  reload();
                  update();
                })
              }
            >
              {chat.status === "OPEN" ? "Close" : "Reopen"} ticket
            </button>
          )}
          {chat?.status !== "CLOSED" && (
            <form className="stack" onSubmit={send}>
              {!key && <Input label="Subject" name="subject" />}
              <Input type="textarea" label="Message" name="body" />
              <button className="primary">Send</button>
            </form>
          )}
        </section>
      </div>
    </Page>
  );
}
export function Offers() {
  const [data, , error] = useLoad("/offers"),
    { t } = useApp();
  return (
    <Page title={t.offers}>
      {data ? (
        data.length ? (
          data.map((o) => (
            <section key={o.code} className="panel">
              <h2>
                {o.percent}% off · {o.code}
              </h2>
              <p>
                {o.name || "All stays"} · Use this code at checkout by{" "}
                {o.until_day}
              </p>
              <Link
                className="textlink"
                to={o.property_id ? "/stay/" + o.property_id : "/search"}
              >
                Explore stays →
              </Link>
            </section>
          ))
        ) : (
          <p>No active offers.</p>
        )
      ) : (
        <Loading error={error} />
      )}
    </Page>
  );
}
