import { useState, useMemo } from "react";

/*
 * Metadata & lineage explorer.
 *
 * A data-catalogue view (DCAT-style) surfacing the governance metadata the
 * pipeline captures (see the meta_dataset table in pipeline/warehouse.py) plus
 * a transparent quality score derived from the QA findings — not a magic number.
 * The lineage panel mirrors the real pipeline stages: every published figure is
 * traceable back to a dated source pull.
 *
 * Metadata values are illustrative, shaped from how Eurostat/EEA describe these
 * datasets; wire to the warehouse's meta_dataset + fact_qa tables to go live.
 */

const DATASETS = {
  env_wasmun: {
    id: "env_wasmun",
    title: "Municipal waste by waste management operations",
    publisher: "Eurostat (European Union)",
    steward: "EEA — Circular Economy and Clean Industry unit",
    licence: "Eurostat open data — reuse permitted with attribution",
    frequency: "Annual",
    temporalCoverage: "2010–2022",
    geoCoverage: "EU-27, EFTA, EU candidate countries",
    unit: "Thousand tonnes (THS_T)",
    legalBasis: "Waste Framework Directive 2008/98/EC (am. 2018)",
    keywords: ["municipal waste", "recycling", "WFD", "circular economy"],
    sourceUpdated: "2026-03-14",
    snapshot: "2026-06-29",
    records: 6, // country-year records in the demo pull
    findings: {
      completeness: { errors: 1, warnings: 0 },
      internal_consistency: { errors: 0, warnings: 1 },
      plausibility: { errors: 0, warnings: 1 },
      coherence: { errors: 0, warnings: 0 },
    },
  },
  env_waspac: {
    id: "env_waspac",
    title: "Packaging waste by material and management operation",
    publisher: "Eurostat (European Union)",
    steward: "EEA — Circular Economy and Clean Industry unit",
    licence: "Eurostat open data — reuse permitted with attribution",
    frequency: "Annual",
    temporalCoverage: "2010–2022",
    geoCoverage: "EU-27, EFTA, EU candidate countries",
    unit: "Thousand tonnes (THS_T)",
    legalBasis: "Packaging & Packaging Waste Directive 94/62/EC (am. 2018)",
    keywords: ["packaging", "recycling", "materials", "PPWD"],
    sourceUpdated: "2026-02-28",
    snapshot: "2026-06-29",
    records: 12, // country-year-material records in the demo pull
    findings: {
      completeness: { errors: 1, warnings: 0 },
      internal_consistency: { errors: 0, warnings: 0 },
      plausibility: { errors: 0, warnings: 0 },
      coherence: { errors: 1, warnings: 0 },
    },
  },
};

const W_ERROR = 12, W_WARN = 4;

function scoreOf(ds) {
  const e = Object.values(ds.findings).reduce((a, c) => a + c.errors, 0);
  const w = Object.values(ds.findings).reduce((a, c) => a + c.warnings, 0);
  const score = Math.max(0, Math.min(100, 100 - W_ERROR * e - W_WARN * w));
  return { score, errors: e, warnings: w };
}

function scoreColour(s) {
  return s >= 80 ? "var(--moss)" : s >= 60 ? "var(--amber)" : "var(--clay)";
}

const LINEAGE = (id) => [
  { t: "Source", s: `Eurostat ${id}`, k: "provenance" },
  { t: "Acquisition", s: "dated snapshot → data/raw/", k: "lineage" },
  { t: "Validation", s: "QA engine · severity model", k: "lineage" },
  { t: "Indicators", s: "distance-to-target", k: "lineage" },
  { t: "Warehouse", s: "SQLite star schema", k: "lineage" },
  { t: "Products", s: "dashboard · fact sheets", k: "lineage" },
];

export default function MetadataExplorer() {
  const [sel, setSel] = useState("env_wasmun");
  const ds = DATASETS[sel];
  const q = useMemo(() => scoreOf(ds), [ds]);

  const meta = [
    ["Dataset", ds.id],
    ["Title", ds.title],
    ["Publisher / owner", ds.publisher],
    ["Data steward", ds.steward],
    ["Licence", ds.licence],
    ["Update frequency", ds.frequency],
    ["Temporal coverage", ds.temporalCoverage],
    ["Geographic coverage", ds.geoCoverage],
    ["Unit", ds.unit],
    ["Legal basis", ds.legalBasis],
    ["Source last updated", ds.sourceUpdated],
    ["Pipeline snapshot", ds.snapshot],
  ];

  const C = 2 * Math.PI * 34; // donut circumference

  return (
    <div className="meta">
      <style>{CSS}</style>

      <header>
        <p className="eyebrow">Data catalogue · metadata &amp; governance</p>
        <h1>Metadata &amp; lineage</h1>
        <p className="sub">
          Catalogue metadata for each waste data flow, the lineage from source to
          published product, and a quality score derived transparently from the
          validation findings — not a magic number. Every figure is traceable to a
          dated source pull.
        </p>
        <div className="tabs">
          {Object.values(DATASETS).map((d) => (
            <button key={d.id} className={sel === d.id ? "on" : ""} onClick={() => setSel(d.id)}>
              {d.id}
            </button>
          ))}
        </div>
      </header>

      <div className="cols">
        <article className="card meta-card">
          <p className="eyebrow">Metadata</p>
          <dl>
            {meta.map(([k, v]) => (
              <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
            ))}
          </dl>
          <div className="kw">
            {ds.keywords.map((k) => <span key={k} className="tag">{k}</span>)}
          </div>
        </article>

        <article className="card score-card">
          <p className="eyebrow">Quality score</p>
          <div className="donut-wrap">
            <svg viewBox="0 0 80 80" className="donut" role="img" aria-label={`Quality score ${q.score}`}>
              <circle cx="40" cy="40" r="34" fill="none" stroke="rgba(20,48,42,.10)" strokeWidth="8" />
              <circle cx="40" cy="40" r="34" fill="none" stroke={scoreColour(q.score)} strokeWidth="8"
                strokelinecap="round" strokeDasharray={C}
                strokeDashoffset={C * (1 - q.score / 100)} transform="rotate(-90 40 40)" />
              <text x="40" y="40" textAnchor="middle" dominantBaseline="central"
                className="score-num" fill="var(--ink)">{q.score}</text>
            </svg>
            <p className="score-cap">
              {q.errors} error{q.errors === 1 ? "" : "s"} · {q.warnings} warning{q.warnings === 1 ? "" : "s"}<br />
              across {ds.records} records
            </p>
          </div>
          <div className="breakdown">
            {Object.entries(ds.findings).map(([rule, c]) => {
              const ok = c.errors === 0 && c.warnings === 0;
              const col = c.errors ? "var(--red)" : c.warnings ? "var(--amber)" : "var(--moss)";
              return (
                <div key={rule} className="brow">
                  <span className="dot" style={{ background: col }} />
                  <span className="brule">{rule}</span>
                  <span className="bval">{ok ? "pass" : `${c.errors}E · ${c.warnings}W`}</span>
                </div>
              );
            })}
          </div>
          <p className="formula">score = 100 − {W_ERROR}·errors − {W_WARN}·warnings</p>
        </article>
      </div>

      <article className="card lineage-card">
        <p className="eyebrow">Lineage &amp; provenance</p>
        <div className="lineage">
          {LINEAGE(ds.id).map((n, i, arr) => (
            <div className="lnode-wrap" key={n.t}>
              <div className={`lnode ${n.k}`}>
                <span className="lt">{n.t}</span>
                <span className="ls">{n.s}</span>
              </div>
              {i < arr.length - 1 && <span className="larrow">→</span>}
            </div>
          ))}
        </div>
        <p className="hint">
          Provenance = the originating source; lineage = every transformation between
          source and product. The dated snapshot makes the chain reproducible.
        </p>
      </article>

      <footer className="foot">
        Metadata illustrative, shaped from Eurostat/EEA dataset descriptions — not
        official values. Live values come from the warehouse <code>meta_dataset</code>
        and <code>fact_qa</code> tables.
      </footer>
    </div>
  );
}

const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;600;700&family=Inter:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500&display=swap');

.meta {
  --paper:#F2F4F0; --ink:#14302A; --ink-soft:#4A6258; --moss:#2F7A66;
  --clay:#C26B3C; --amber:#D6A23E; --red:#AE3F3B; --line:rgba(20,48,42,.14);
  --disp:'Space Grotesk',system-ui,sans-serif; --body:'Inter',system-ui,sans-serif;
  --mono:'IBM Plex Mono',ui-monospace,monospace;
  max-width:960px; margin:0 auto; padding:28px 24px 40px;
  background:var(--paper); color:var(--ink); font-family:var(--body); -webkit-font-smoothing:antialiased;
}
.meta * { box-sizing:border-box; }
.eyebrow { font-family:var(--mono); font-size:11px; letter-spacing:.06em; text-transform:uppercase; color:var(--ink-soft); margin:0 0 10px; }
.meta h1 { font-family:var(--disp); font-weight:700; font-size:clamp(24px,4vw,34px); line-height:1.1; margin:0 0 12px; }
.sub { font-size:14.5px; line-height:1.55; color:var(--ink-soft); max-width:64ch; margin:0 0 16px; }
code { font-family:var(--mono); font-size:.92em; background:rgba(20,48,42,.06); padding:1px 5px; border-radius:4px; }

.tabs { display:inline-flex; border:1px solid var(--line); border-radius:8px; overflow:hidden; }
.tabs button { font-family:var(--mono); font-size:12.5px; padding:7px 15px; background:transparent; border:0; color:var(--ink-soft); cursor:pointer; }
.tabs button.on { background:var(--ink); color:var(--paper); }
.tabs button:focus-visible { outline:2px solid var(--moss); outline-offset:-2px; }

.cols { display:grid; grid-template-columns:1.6fr 1fr; gap:16px; margin:18px 0 16px; }
.card { background:#fff; border:1px solid var(--line); border-radius:12px; padding:18px; }

.meta-card dl { display:grid; gap:0; margin:0; }
.meta-card dl div { display:grid; grid-template-columns:170px 1fr; gap:12px; padding:7px 0; border-bottom:1px dotted var(--line); }
.meta-card dt { font-size:12px; color:var(--ink-soft); font-family:var(--mono); }
.meta-card dd { margin:0; font-size:13.5px; }
.kw { display:flex; flex-wrap:wrap; gap:6px; margin-top:12px; }
.tag { font-family:var(--mono); font-size:11px; color:var(--ink-soft); border:1px solid var(--line); border-radius:20px; padding:2px 10px; }

.score-card { display:flex; flex-direction:column; }
.donut-wrap { display:flex; align-items:center; gap:14px; margin-bottom:14px; }
.donut { width:96px; height:96px; flex:0 0 auto; }
.score-num { font-family:var(--disp); font-weight:700; font-size:22px; }
.score-cap { font-size:12px; color:var(--ink-soft); line-height:1.5; font-family:var(--mono); margin:0; }
.breakdown { display:grid; gap:7px; }
.brow { display:grid; grid-template-columns:14px 1fr auto; align-items:center; gap:8px; font-size:12.5px; }
.brule { font-family:var(--mono); font-size:12px; color:var(--ink); }
.bval { font-family:var(--mono); font-size:11.5px; color:var(--ink-soft); }
.dot { width:9px; height:9px; border-radius:50%; display:inline-block; }
.formula { font-family:var(--mono); font-size:10.5px; color:var(--ink-soft); margin:14px 0 0; }

.lineage-card { margin-bottom:16px; }
.lineage { display:flex; align-items:stretch; gap:8px; flex-wrap:wrap; margin-top:4px; }
.lnode-wrap { display:flex; align-items:center; gap:8px; }
.lnode { display:flex; flex-direction:column; gap:3px; border:1px solid var(--line); border-radius:9px; padding:10px 12px; min-width:120px; background:#fff; }
.lnode.provenance { border-color:var(--moss); border-width:1.5px; }
.lt { font-family:var(--disp); font-weight:600; font-size:13px; }
.ls { font-family:var(--mono); font-size:10.5px; color:var(--ink-soft); }
.larrow { color:var(--ink-soft); font-size:16px; }
.hint { font-size:11.5px; color:var(--ink-soft); margin:14px 0 0; font-style:italic; }

.foot { margin-top:8px; padding-top:14px; border-top:1px solid var(--line); font-size:11px; color:var(--ink-soft); font-family:var(--mono); line-height:1.6; }

@media (max-width:680px) {
  .cols { grid-template-columns:1fr; }
  .meta-card dl div { grid-template-columns:130px 1fr; }
}
`;
