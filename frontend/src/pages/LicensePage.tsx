import { useCallback, useEffect, useState } from "react";
import { LoadingSkeleton } from "../components/LoadingSkeleton";
import { activateLicense, deactivateLicense, getLicense, type LicenseStatusData } from "../services/api";

const SUPPORT_URL = "https://ko-fi.com/Jaethetech";

const proFeatures: Array<{ title: string; description: string }> = [
  { title: "Internet research", description: "Let JAE retrieve public web pages to ground an answer, with citations." },
  { title: "Model choice", description: "Pick any model in the manifest for a chat; free edition uses the automatic selector." },
  { title: "Portable USB storage", description: "Carry your encrypted chat database on a removable drive between machines." },
  { title: "Encrypted backup export", description: "Export verified backup archives off this device for safekeeping." },
  { title: "Supporter badge", description: "Your name in the Supporters page with a link you choose." },
];

export function LicensePage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [status, setStatus] = useState<LicenseStatusData | null>(null);
  const [keyInput, setKeyInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  const refresh = useCallback(() => {
    getLicense()
      .then((res) => setStatus(res.data ?? null))
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const activate = () => {
    if (!keyInput.trim()) {
      setNotice("Paste your license key first.");
      return;
    }
    setBusy(true);
    setNotice("");
    activateLicense(keyInput.trim())
      .then((res) => {
        setStatus(res.data ?? null);
        setKeyInput("");
        setNotice(res.message || "License activated.");
      })
      .catch((err: Error) => setNotice(err.message))
      .finally(() => setBusy(false));
  };

  const deactivate = () => {
    setBusy(true);
    setNotice("");
    deactivateLicense()
      .then((res) => {
        setStatus(res.data ?? null);
        setNotice(res.message || "License removed.");
      })
      .catch((err: Error) => setNotice(err.message))
      .finally(() => setBusy(false));
  };

  const isPro = status?.state === "pro";

  return (
    <section className="page">
      <div className="panel">
        <div className="panel-header">
          <h3>License</h3>
          <div className="chip-row">
            <span className="chip">{isPro ? "JAE Pro" : "Free edition"}</span>
            <span className="chip">offline verification</span>
          </div>
        </div>
        {loading && <LoadingSkeleton variant="cards" rows={3} />}
        {error && <p className="muted">Failed to load: {error}</p>}
        {!loading && !error && status && (
          <>
            <div className="stat-grid">
              <article className="stat-card">
                <p className="stat-label">Edition</p>
                <p className="stat-value">{status.tier === "PRO" ? "JAE Pro" : "JAE Free"}</p>
              </article>
              {status.owner && (
                <article className="stat-card">
                  <p className="stat-label">Licensed to</p>
                  <p className="stat-value">{status.owner}</p>
                </article>
              )}
              {status.license_id && (
                <article className="stat-card">
                  <p className="stat-label">License ID</p>
                  <p className="stat-value">{status.license_id}</p>
                </article>
              )}
            </div>
            <p className="muted" style={{ marginTop: "12px" }}>
              {status.message}
            </p>

            {!isPro && (
              <div style={{ marginTop: "16px" }}>
                {status.activation_available ? (
                  <>
                    <p className="muted">Paste the license key you received after purchase:</p>
                    <textarea
                      className="license-key-input"
                      rows={4}
                      value={keyInput}
                      onChange={(event) => setKeyInput(event.target.value)}
                      placeholder="Paste your JAE license key here"
                      spellCheck={false}
                    />
                    <div className="action-row" style={{ marginTop: "8px" }}>
                      <button type="button" className="button-primary" onClick={activate} disabled={busy}>
                        {busy ? "Activating…" : "Activate"}
                      </button>
                    </div>
                    {SUPPORT_URL && (
                      <p className="muted" style={{ marginTop: "12px" }}>
                        No key yet?{" "}
                        <a href={SUPPORT_URL} target="_blank" rel="noreferrer">
                          Get JAE Pro on Ko-fi
                        </a>
                        .
                      </p>
                    )}
                  </>
                ) : (
                  <p className="muted">
                    License activation is not configured in this build. You can support JAE development at{" "}
                    <a href={SUPPORT_URL} target="_blank" rel="noreferrer">
                      {SUPPORT_URL}
                    </a>
                    .
                  </p>
                )}
              </div>
            )}

            {isPro && (
              <div className="action-row" style={{ marginTop: "12px" }}>
                <button type="button" onClick={deactivate} disabled={busy}>
                  {busy ? "Removing…" : "Remove license from this device"}
                </button>
              </div>
            )}

            {notice && (
              <p className="muted" style={{ marginTop: "12px" }}>
                {notice}
              </p>
            )}

            <div style={{ marginTop: "24px" }}>
              <h4>What is included</h4>
              <div className="stat-grid" style={{ marginTop: "8px" }}>
                <article className="stat-card">
                  <p className="stat-label">Free edition</p>
                  <ul className="feature-list">
                    <li>Unlimited local chat</li>
                    <li>Conversation history and memory</li>
                    <li>Model downloads with integrity checks</li>
                    <li>Local encrypted backup create and restore</li>
                  </ul>
                </article>
                <article className="stat-card">
                  <p className="stat-label">JAE Pro</p>
                  <ul className="feature-list">
                    {proFeatures.map((feature) => (
                      <li key={feature.title}>
                        <strong>{feature.title}</strong> — {feature.description}
                      </li>
                    ))}
                  </ul>
                </article>
              </div>
              <p className="muted" style={{ marginTop: "12px" }}>
                Licenses are verified offline on this device. JAE never phones home.
              </p>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
