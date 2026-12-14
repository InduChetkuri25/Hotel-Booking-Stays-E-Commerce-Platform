import { useState, useEffect, useRef } from "react";
import { Fingerprint, ShieldCheck } from "lucide-react";
import { api, useApp, Input, fields, useLoad } from "./ui";

function Google({ clientId, onResult }) {
  const root = useRef(null);
  const { run } = useApp();
  const [error, fail] = useState(false);
  useEffect(() => {
    let live = true;
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.onerror = () => fail(true);
    script.onload = () =>
      run(async () => {
        const { nonce } = await api("/auth/google/start", {});
        if (!live) return;
        const google = window.google.accounts.id;
        google.initialize({
          client_id: clientId,
          nonce,
          callback: ({ credential }) =>
            run(async () =>
              onResult(await api("/auth/google", { credential })),
            ),
        });
        google.renderButton(root.current, { theme: "outline", size: "large" });
      });
    document.head.append(script);
    return () => {
      live = false;
      script.remove();
    };
  }, [clientId]);
  return (
    <div ref={root}>{error ? "Google sign-in is unavailable." : null}</div>
  );
}
export function OtherSignIn({ onResult }) {
  const [config] = useLoad("/auth/options");
  const { run } = useApp();
  async function passkey() {
    const { startAuthentication } = await import("@simplewebauthn/browser");
    const optionsJSON = await api("/auth/passkey/start", {});
    const response = await startAuthentication({ optionsJSON });
    await onResult(
      await api("/auth/passkey/finish", {
        response,
        challenge: optionsJSON.challenge,
      }),
    );
  }
  return (
    <>
      {config?.passkeys && window.PublicKeyCredential && (
        <button className="outline" type="button" onClick={() => run(passkey)}>
          <Fingerprint size={18} />
          Sign in with a passkey
        </button>
      )}
      {config?.google && (
        <Google clientId={config.google} onResult={onResult} />
      )}
    </>
  );
}
export function Security({ settings: s, reload }) {
  const [setup, set] = useState(null);
  const { run, toast } = useApp();
  if (!s || !(s.totpAvailable || s.passkeyAvailable || s.passkeys || s.mfa))
    return null;
  if (!s.passwordSet)
    return (
      <p>
        To set up additional sign-in options or delete your account, use Forgot
        password on the sign-in screen to set a password first.
      </p>
    );
  function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const body = fields(event);
    body.action = event.nativeEvent.submitter.value;
    run(async () => {
      const result = await api("/auth/security", body);
      if (body.action === "addKey") {
        const { startRegistration } = await import("@simplewebauthn/browser");
        const response = await startRegistration({ optionsJSON: result });
        await api("/auth/passkey/register", {
          response,
          challenge: result.challenge,
        });
      }
      if (result.qr) {
        set(result);
        return;
      }
      form.reset();
      set(result.codes ? result : null);
      reload();
      toast("Sign-in options updated");
    });
  }
  return (
    <>
      <h2>Sign-in security</h2>
      {setup?.codes ? (
        <div className="panel stack">
          <h3>Save your recovery codes</h3>
          <p>
            Each code works once in place of an authenticator code. Save them
            somewhere secure before leaving this screen.
          </p>
          {setup.codes.map((c) => (
            <code key={c}>{c}</code>
          ))}
          <button className="primary" onClick={() => set(null)}>
            I saved my codes
          </button>
        </div>
      ) : (
        <details className="panel">
          <summary>
            Authenticator {s.mfa ? "on" : "off"} · {s.passkeys} passkeys
          </summary>
          <form className="stack" onSubmit={submit}>
            <Input
              type="password"
              name="password"
              autoComplete="current-password"
              label="Current password"
            />
            {setup?.qr && (
              <>
                <p>
                  Scan with an authenticator app or enter the setup key. Finish
                  within 10 minutes.
                </p>
                <img
                  width="220"
                  src={setup.qr}
                  alt="Authenticator setup QR code"
                />
                <code style={{ overflowWrap: "anywhere" }}>{setup.secret}</code>
              </>
            )}
            {(setup?.qr || s.mfa) && (
              <Input
                name="otp"
                label={
                  s.mfa
                    ? "Authenticator or recovery code"
                    : "Six-digit authenticator code"
                }
                autoComplete="one-time-code"
              />
            )}
            {setup?.qr ? (
              <>
                <button className="primary" value="enable">
                  Confirm authenticator
                </button>
                <button type="button" onClick={() => set(null)}>
                  Cancel
                </button>
              </>
            ) : (
              <>
                {s.mfa ? (
                  <button className="outline" value="disable">
                    Turn off authenticator
                  </button>
                ) : (
                  s.totpAvailable && (
                    <button className="outline" value="start">
                      <ShieldCheck size={18} /> Set up authenticator
                    </button>
                  )
                )}
                {s.passkeyAvailable && window.PublicKeyCredential && (
                  <button className="outline" value="addKey">
                    <Fingerprint size={18} />
                    Add a passkey
                  </button>
                )}
                {s.passkeys > 0 && (
                  <button
                    className="danger"
                    value="removeKeys"
                    onClick={(e) => {
                      if (!confirm("Remove all registered passkeys?"))
                        e.preventDefault();
                    }}
                  >
                    Remove all passkeys
                  </button>
                )}
              </>
            )}
          </form>
        </details>
      )}
    </>
  );
}
