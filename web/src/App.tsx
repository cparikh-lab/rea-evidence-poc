import { useEffect, useMemo, useState } from "react";
import {
  ablation,
  appById,
  apps,
  evidenceForApp,
  formatBytes,
  formatCount,
  formatExactBytes,
  formatObservationValue,
  formatRatio,
  humanizeByteCopy,
  type AppId,
} from "./data";
import { ApkExplorer } from "./scene/ApkExplorer";

type Theme = "light" | "dark";

function preferredTheme(): Theme {
  const stored = localStorage.getItem("theme");
  if (stored === "light" || stored === "dark") return stored;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function logWidth(bytes: number, maxBytes: number): string {
  const min = Math.log10(100);
  const max = Math.log10(maxBytes);
  const value = Math.log10(Math.max(bytes, 100));
  const pct = ((value - min) / (max - min)) * 100;
  return `${Math.max(2, Math.min(100, pct)).toFixed(2)}%`;
}

export default function App() {
  const [theme, setTheme] = useState<Theme>(() =>
    typeof window === "undefined" ? "light" : preferredTheme(),
  );
  const [appId, setAppId] = useState<AppId>("telegram");
  const [recordId, setRecordId] = useState("tg-ev-003");
  const [openTrap, setOpenTrap] = useState<string | null>(ablation.traps[0]?.id ?? null);
  const [openWin, setOpenWin] = useState<string | null>(ablation.cliWins[0]?.id ?? null);

  const app = appById(appId);
  const records = evidenceForApp(appId);
  const record = records.find((item) => item.id === recordId) ?? records[0]!;

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
    localStorage.setItem("theme", theme);
  }, [theme]);

  useEffect(() => {
    const first = evidenceForApp(appId)[0];
    if (first) setRecordId(first.id);
  }, [appId]);

  const bars = useMemo(
    () => [
      { id: "raw", label: "Unfiltered raw CLI", bytes: ablation.rawCliBytes },
      { id: "evidence", label: "Evidence v2", bytes: ablation.evidenceV2Bytes },
      { id: "expert", label: "Expert-filtered CLI", bytes: ablation.expertCliBytes },
      { id: "query", label: "Single readelf query", bytes: ablation.singleQuery.bytes },
    ],
    [],
  );

  return (
    <div className="page">
      <header className="site-header">
        <div className="header-inner">
          <div>
            <p className="kicker">LAB-02 · REA Evidence Contract</p>
            <h1>Four APKs, one Evidence v2 contract</h1>
          </div>
          <div className="header-actions">
            <a href="https://cparikh-lab.github.io">Lab</a>
            <a href="https://github.com/cparikh-lab/rea-evidence-poc">GitHub</a>
            <button
              type="button"
              className="theme-toggle"
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            >
              {theme === "dark" ? "Light" : "Dark"}
            </button>
          </div>
        </div>
      </header>

      <main className="main">
        <p className="lede">
          Static structural inspection of Telegram, Brave, WhatsApp, and Signal. The contract
          keeps SHA-256 provenance, observations, and explicit limitations. Unfiltered CLI dumps
          stay available as the measurement source.
        </p>

        <div className="app-switch" role="tablist" aria-label="Benchmark apps">
          {apps.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={item.id === appId}
              className={item.id === appId ? "is-active" : ""}
              onClick={() => setAppId(item.id)}
            >
              {item.shortName}
            </button>
          ))}
        </div>

        <section className="meta-grid">
          <article>
            <p className="kicker">Package</p>
            <p className="mono">{app.packageName}</p>
            <p className="muted">
              {app.versionName} · versionCode {formatCount(app.versionCode)}
            </p>
          </article>
          <article>
            <p className="kicker">APK</p>
            <p className="mono" title={formatExactBytes(app.apk.bytes)}>
              {formatBytes(app.apk.bytes)}
            </p>
            <p className="muted">{app.apk.abi}</p>
          </article>
          <article>
            <p className="kicker">SHA-256</p>
            <p className="mono hash">{app.apk.sha256}</p>
          </article>
        </section>

        <section className="size-grid" aria-label="Layer and library sizes">
          <article>
            <p className="kicker">DEX</p>
            <p className="mono" title={formatExactBytes(app.dex.bytes)}>
              {formatBytes(app.dex.bytes)}
            </p>
            <p className="muted">
              {app.dex.files} DEX {app.dex.version} files
            </p>
          </article>
          <article>
            <p className="kicker">Flagship native</p>
            <p className="mono" title={formatExactBytes(app.flagship.bytes)}>
              {formatBytes(app.flagship.bytes)}
            </p>
            <p className="muted">{app.flagship.name}</p>
          </article>
          <article>
            <p className="kicker">arm64 native</p>
            <p className="mono" title={formatExactBytes(app.apk.arm64NativeBytes)}>
              {formatBytes(app.apk.arm64NativeBytes)}
            </p>
            <p className="muted">{app.apk.uncompressedNativePercent}% uncompressed share</p>
          </article>
          <article>
            <p className="kicker">Evidence v2</p>
            <p className="mono" title={formatExactBytes(app.fullApp.evidenceBytes)}>
              {formatBytes(app.fullApp.evidenceBytes)}
            </p>
            <p className="muted" title={formatExactBytes(app.fullApp.rawCliBytes)}>
              raw CLI {formatBytes(app.fullApp.rawCliBytes)}
            </p>
          </article>
        </section>

        <ApkExplorer app={app} theme={theme} />

        <section className="section">
          <div className="section-head">
            <h2>Honest A/B ablation</h2>
            <p className="muted">Log scale across the frozen 4-app totals.</p>
          </div>
          <div className="bars">
            {bars.map((bar) => (
              <div key={bar.id} className="bar-row">
                <div className="bar-label">
                  <span>{bar.label}</span>
                  <span className="mono" title={formatExactBytes(bar.bytes)}>
                    {formatBytes(bar.bytes)}
                  </span>
                </div>
                <div className="bar-track">
                  <div
                    className={`bar-fill bar-${bar.id}`}
                    style={{ width: logWidth(bar.bytes, ablation.rawCliBytes) }}
                  />
                </div>
              </div>
            ))}
          </div>
          <p className="muted">
            Full Evidence v2 is {formatRatio(ablation.evidenceVsRawRatio)} smaller than unfiltered
            CLI. Expert-filtered CLI is {formatBytes(ablation.expertCliBytes)}, less than half of
            Evidence v2. The single query is {ablation.singleQuery.milliseconds} ms.
          </p>
        </section>

        <section className="section split">
          <div>
            <h2>Silent raw-CLI traps</h2>
            <div className="cards">
              {ablation.traps.map((trap) => (
                <button
                  key={trap.id}
                  type="button"
                  className={`card ${openTrap === trap.id ? "is-open" : ""}`}
                  onClick={() => setOpenTrap(openTrap === trap.id ? null : trap.id)}
                >
                  <strong>{trap.title}</strong>
                  {openTrap === trap.id ? <p>{humanizeByteCopy(trap.detail)}</p> : null}
                </button>
              ))}
            </div>
          </div>
          <div>
            <h2>Where raw CLI wins</h2>
            <div className="cards">
              {ablation.cliWins.map((win) => (
                <button
                  key={win.id}
                  type="button"
                  className={`card ${openWin === win.id ? "is-open" : ""}`}
                  onClick={() => setOpenWin(openWin === win.id ? null : win.id)}
                >
                  <strong>{win.title}</strong>
                  {openWin === win.id ? <p>{humanizeByteCopy(win.detail)}</p> : null}
                </button>
              ))}
            </div>
          </div>
        </section>

        <section className="section">
          <div className="section-head">
            <h2>Evidence v2 inspector</h2>
            <p className="muted">
              {records.length} records for {app.shortName}. Digest is the measured APK SHA-256.
            </p>
          </div>
          <div className="record-tabs">
            {records.map((item) => (
              <button
                key={item.id}
                type="button"
                className={item.id === record.id ? "is-active" : ""}
                onClick={() => setRecordId(item.id)}
              >
                {item.id}
              </button>
            ))}
          </div>
          <div className="inspector">
            <div>
              <p className="kicker">Target</p>
              <p className="mono">{record.target.name}</p>
              <p className="muted">
                confidence {record.confidence} · {record.target.kind}
                {record.target.bytes != null ? (
                  <>
                    {" · "}
                    <span title={formatExactBytes(record.target.bytes)}>
                      {formatBytes(record.target.bytes)}
                    </span>
                  </>
                ) : null}
              </p>
              <p className="kicker">Observations</p>
              <ul className="obs">
                {record.observations.map((obs) => (
                  <li key={obs.id}>
                    <span className="mono">{obs.layer}</span>{" "}
                    <strong>{obs.claim}</strong>
                    <pre>{formatObservationValue(obs.value, obs.unit)}</pre>
                  </li>
                ))}
              </ul>
              <p className="kicker">Limitations</p>
              <ul className="limits">
                {record.limitations.map((item) => (
                  <li key={item}>{humanizeByteCopy(item)}</li>
                ))}
              </ul>
            </div>
            <pre className="json">{JSON.stringify(record, null, 2)}</pre>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <p>
          <a href="https://cparikh-lab.github.io">cparikh-lab.github.io</a>
          {" · "}
          <a href="https://github.com/cparikh-lab/rea-evidence-poc">
            github.com/cparikh-lab/rea-evidence-poc
          </a>
        </p>
        <p className="muted">
          Defensive static inspection only. No decompilation. No vulnerability scanning.
        </p>
      </footer>
    </div>
  );
}
