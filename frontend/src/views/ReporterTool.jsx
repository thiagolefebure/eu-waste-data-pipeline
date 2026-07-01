import { useState, useMemo, useRef } from "react";
import Papa from "papaparse";

/*
 * Reporter submission & validation tool.
 *
 * Mirrors the EEA <-> data-provider exchange: a national authority checks a
 * waste data file BEFORE it enters the flow, gets a Reportnet-style validation
 * report (severity + plain-language fix), corrects in place, and resubmits.
 *
 * The validation rules below are a JavaScript port of the pipeline's QA engine
 * (pipeline/qa.py), so the demo runs fully client-side. In production the SAME
 * rules run server-side at submission — exactly what docs/reporting-tool-business-case.md
 * recommends.
 */

const REQUIRED_OPS = ["GEN", "RCY", "DSP_L", "DSP_I"];
const ALLOWED_UNITS = ["THS_T"];
const SEV = { BLOCKER: "var(--red)", ERROR: "var(--red)", WARNING: "var(--amber)" };
const SEV_RANK = { BLOCKER: 0, ERROR: 1, WARNING: 2 };

const EXAMPLE_CSV = `geo,year,wst_oper,unit,value
DE,2020,GEN,THS_T,50000
DE,2022,GEN,THS_T,49000
DE,2020,RCY,THS_T,33500
DE,2022,RCY,THS_T,33000
DE,2020,DSP_L,THS_T,500
DE,2022,DSP_L,THS_T,400
DE,2020,DSP_I,THS_T,16000
DE,2022,DSP_I,THS_T,16400
FR,2020,GEN,THS_T,38000
FR,2022,GEN,THS_T,39000
FR,2020,RCY,THS_T,16000
FR,2022,RCY,THS_T,17000
FR,2020,DSP_L,THS_T,6000
FR,2022,DSP_L,THS_T,5500
FR,2020,DSP_I,THS_T,16000
FR,2022,DSP_I,THS_T,16500
RO,2020,GEN,THS_T,5000
RO,2022,GEN,THS_T,8000
RO,2020,RCY,THS_T,600
RO,2022,RCY,THS_T,
RO,2020,DSP_L,THS_T,4000
RO,2022,DSP_L,THS_T,6500
RO,2020,DSP_I,THS_T,400
RO,2022,DSP_I,THS_T,900`;

function validate(rows) {
  const f = [];
  const add = (severity, rule, geo, year, message, fix, row = null) =>
    f.push({ severity, rule, geo, year, message, fix, row });

  // schema
  rows.forEach((r, i) => {
    const raw = r.value;
    const v = Number(raw);
    if (raw === "" || raw == null || isNaN(v) || v < 0)
      add("BLOCKER", "schema", r.geo, r.year, `Value '${raw ?? ""}' is not a valid non-negative number`,
        "Enter a numeric, non-negative value (thousand tonnes).", i);
    if (!/^\d{4}$/.test(String(r.year)))
      add("ERROR", "schema", r.geo, r.year, `Year '${r.year}' is not a 4-digit year`,
        "Use a 4-digit year, e.g. 2022.", i);
    if (!REQUIRED_OPS.includes(r.wst_oper))
      add("ERROR", "schema", r.geo, r.year, `Operation '${r.wst_oper}' is not in the code list`,
        `Use one of: ${REQUIRED_OPS.join(", ")}.`, i);
    if (r.unit && !ALLOWED_UNITS.includes(r.unit))
      add("WARNING", "schema", r.geo, r.year, `Unit '${r.unit}' is unexpected`,
        "Expected THS_T (thousand tonnes).", i);
  });

  // group by geo|year
  const groups = {};
  rows.forEach((r) => {
    const k = `${r.geo}|${r.year}`;
    (groups[k] ||= {})[r.wst_oper] = r.value === "" ? NaN : Number(r.value);
  });
  const geos = [...new Set(rows.map((r) => r.geo))];
  const years = [...new Set(rows.map((r) => r.year))];

  // completeness
  geos.forEach((g) => years.forEach((y) => {
    const cell = groups[`${g}|${y}`] || {};
    REQUIRED_OPS.forEach((op) => {
      if (!(op in cell))
        add("ERROR", "completeness", g, y, `Missing required operation '${op}'`,
          `Add a row for ${g} ${y} with operation ${op}.`);
    });
  }));

  // internal consistency + coherence
  Object.entries(groups).forEach(([k, cell]) => {
    const [g, y] = k.split("|");
    const gen = cell.GEN;
    if (gen != null && !isNaN(gen) && gen !== 0) {
      const comps = ["RCY", "DSP_L", "DSP_I"].filter((o) => o in cell && !isNaN(cell[o]));
      if (comps.length === 3) {
        const s = comps.reduce((a, o) => a + cell[o], 0);
        const d = (Math.abs(s - gen) / gen) * 100;
        if (d >= 5)
          add("ERROR", "internal_consistency", g, y, `Components sum ${s} vs total ${gen} (${d.toFixed(1)}% off)`,
            "Reconcile treatment components with the generated total.");
        else if (d >= 1)
          add("WARNING", "internal_consistency", g, y, `Components sum ${s} vs total ${gen} (${d.toFixed(1)}% off)`,
            "Check rounding or a possibly misreported treatment figure.");
      }
      if (!isNaN(cell.RCY) && cell.RCY > gen * 1.0001)
        add("ERROR", "coherence", g, y, `Recycled ${cell.RCY} exceeds generated ${gen}`,
          "Recycled cannot exceed generated; check the figures.");
    }
  });

  // plausibility (YoY on GEN)
  geos.forEach((g) => {
    const series = rows.filter((r) => r.geo === g && r.wst_oper === "GEN")
      .map((r) => ({ y: +r.year, v: Number(r.value) }))
      .filter((p) => !isNaN(p.v)).sort((a, b) => a.y - b.y);
    for (let i = 1; i < series.length; i++) {
      const p = series[i - 1], c = series[i];
      if (p.v) {
        const ch = ((c.v - p.v) / p.v) * 100;
        if (Math.abs(ch) >= 25)
          add("WARNING", "plausibility_yoy", g, String(c.y),
            `GEN changed ${ch >= 0 ? "+" : ""}${ch.toFixed(0)}% from ${p.y} to ${c.y}`,
            "Confirm whether this reflects a real change or a methodology break.");
      }
    }
  });

  return f.sort((a, b) => SEV_RANK[a.severity] - SEV_RANK[b.severity]);
}

export default function ReporterTool() {
  const [rows, setRows] = useState(null);
  const [fileName, setFileName] = useState("");
  const [findings, setFindings] = useState([]);
  const [attempt, setAttempt] = useState(0);
  const [submitted, setSubmitted] = useState(false);
  const fileRef = useRef(null);

  const counts = useMemo(() => {
    const c = { BLOCKER: 0, ERROR: 0, WARNING: 0 };
    findings.forEach((f) => (c[f.severity] += 1));
    return c;
  }, [findings]);

  const blocking = counts.BLOCKER + counts.ERROR;
  const status = !rows ? "no file"
    : submitted ? "submitted"
    : blocking > 0 ? "needs correction"
    : "ready to submit";

  const ingest = (text, name) => {
    const parsed = Papa.parse(text.trim(), { header: true, skipEmptyLines: true });
    const data = parsed.data.map((r) => ({
      geo: (r.geo || "").trim(), year: (r.year || "").trim(),
      wst_oper: (r.wst_oper || "").trim(), unit: (r.unit || "").trim(),
      value: (r.value ?? "").toString().trim(),
    }));
    setRows(data);
    setFileName(name);
    setSubmitted(false);
    setFindings(validate(data));
    setAttempt(1);
  };

  const onFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => ingest(String(reader.result), file.name);
    reader.readAsText(file);
  };

  const updateValue = (i, val) => {
    setRows((prev) => prev.map((r, j) => (j === i ? { ...r, value: val } : r)));
  };

  const revalidate = () => {
    setFindings(validate(rows));
    setAttempt((a) => a + 1);
    setSubmitted(false);
  };

  const submit = () => setSubmitted(true);

  const problemRows = useMemo(() => {
    const s = new Set();
    findings.forEach((f) => { if (f.row != null) s.add(f.row); });
    return s;
  }, [findings]);

  return (
    <div className="rpt">
      <style>{CSS}</style>

      <header>
        <p className="eyebrow">Pre-submission validation · waste data exchange</p>
        <h1>Reporter submission &amp; validation</h1>
        <p className="sub">
          A national authority can check a waste data file <b>before</b> it enters the
          EEA flow, receive a validation report, correct issues in place, and resubmit.
          Validation runs client-side here; in production the same rules run server-side
          at submission.
        </p>

        <div className="bar">
          <button className="btn" onClick={() => ingest(EXAMPLE_CSV, "example_municipal_DE_FR_RO.csv")}>
            Load example file
          </button>
          <button className="btn ghost" onClick={() => fileRef.current?.click()}>
            Upload CSV…
          </button>
          <input ref={fileRef} type="file" accept=".csv,text/csv" onChange={onFile} hidden />
          {fileName && <span className="fname">{fileName}</span>}
        </div>
      </header>

      {!rows && (
        <p className="empty">
          Expected columns: <code>geo, year, wst_oper, unit, value</code> — operations{" "}
          <code>GEN, RCY, DSP_L, DSP_I</code> per country-year. Load the example to see the
          validator catch a missing value, a reconciliation gap and an implausible jump.
        </p>
      )}

      {rows && (
        <>
          <section className={`status status-${status.replace(/\s/g, "-")}`}>
            <div className="status-main">
              <span className="attempt">Attempt {attempt}</span>
              <span className="verdict">
                {status === "submitted" ? "Submission accepted"
                  : status === "ready to submit" ? "Ready to submit"
                  : "Needs correction"}
              </span>
            </div>
            <div className="counts">
              <span><b style={{ color: "var(--red)" }}>{counts.BLOCKER + counts.ERROR}</b> errors</span>
              <span><b style={{ color: "var(--amber)" }}>{counts.WARNING}</b> warnings</span>
            </div>
          </section>

          {findings.length > 0 ? (
            <section className="card">
              <p className="eyebrow">Validation report</p>
              <table className="findings">
                <thead>
                  <tr><th>Severity</th><th>Rule</th><th>Country · Year</th><th>Issue &amp; suggested fix</th></tr>
                </thead>
                <tbody>
                  {findings.map((f, i) => (
                    <tr key={i}>
                      <td><span className="dot" style={{ background: SEV[f.severity] }} />{f.severity}</td>
                      <td className="mono">{f.rule}</td>
                      <td className="mono">{f.geo} · {f.year}</td>
                      <td>{f.message}<br /><span className="fix">→ {f.fix}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          ) : (
            <section className="card ok-card">
              <b>All checks passed.</b> The file is consistent, complete and plausible.
            </section>
          )}

          <section className="card">
            <p className="eyebrow">Submitted data · edit values to correct</p>
            <div className="grid-table">
              <div className="gt-head">
                <span>geo</span><span>year</span><span>operation</span><span>unit</span><span>value</span>
              </div>
              {rows.map((r, i) => (
                <div key={i} className={`gt-row ${problemRows.has(i) ? "bad" : ""}`}>
                  <span className="mono">{r.geo}</span>
                  <span className="mono">{r.year}</span>
                  <span className="mono">{r.wst_oper}</span>
                  <span className="mono">{r.unit}</span>
                  <input
                    className={`cell ${problemRows.has(i) ? "cell-bad" : ""}`}
                    value={r.value}
                    inputMode="decimal"
                    onChange={(e) => updateValue(i, e.target.value)}
                  />
                </div>
              ))}
            </div>
          </section>

          <section className="actions">
            <button className="btn" onClick={revalidate}>Re-validate</button>
            <button className="btn submit" disabled={blocking > 0 || submitted} onClick={submit}>
              {submitted ? "Submitted ✓" : "Submit to EEA flow"}
            </button>
            {submitted && (
              <span className="accepted">
                Accepted — clean of blocking errors. {counts.WARNING > 0 && `${counts.WARNING} warning(s) noted for review.`}
              </span>
            )}
          </section>
        </>
      )}
    </div>
  );
}

const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;600;700&family=Inter:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500&display=swap');

.rpt {
  --paper:#F2F4F0; --ink:#14302A; --ink-soft:#4A6258; --moss:#2F7A66;
  --clay:#C26B3C; --amber:#D6A23E; --red:#AE3F3B; --line:rgba(20,48,42,.14);
  --disp:'Space Grotesk',system-ui,sans-serif; --body:'Inter',system-ui,sans-serif;
  --mono:'IBM Plex Mono',ui-monospace,monospace;
  max-width:960px; margin:0 auto; padding:28px 24px 40px;
  background:var(--paper); color:var(--ink); font-family:var(--body);
  -webkit-font-smoothing:antialiased;
}
.rpt * { box-sizing:border-box; }
.eyebrow { font-family:var(--mono); font-size:11px; letter-spacing:.06em; text-transform:uppercase; color:var(--ink-soft); margin:0 0 10px; }
.rpt h1 { font-family:var(--disp); font-weight:700; font-size:clamp(24px,4vw,34px); line-height:1.1; margin:0 0 12px; }
.sub { font-size:14.5px; line-height:1.55; color:var(--ink-soft); max-width:62ch; margin:0 0 18px; }
.sub b { color:var(--ink); }
code { font-family:var(--mono); font-size:.92em; background:rgba(20,48,42,.06); padding:1px 5px; border-radius:4px; }

.bar { display:flex; align-items:center; gap:10px; flex-wrap:wrap; }
.btn { font-family:var(--mono); font-size:13px; cursor:pointer; background:var(--ink); color:var(--paper); border:0; border-radius:8px; padding:9px 16px; }
.btn:hover { background:#0e2620; }
.btn.ghost { background:transparent; color:var(--ink); border:1px solid var(--line); }
.btn:focus-visible { outline:2px solid var(--moss); outline-offset:2px; }
.btn:disabled { opacity:.45; cursor:not-allowed; }
.fname { font-family:var(--mono); font-size:12px; color:var(--ink-soft); }

.empty { font-size:13.5px; color:var(--ink-soft); line-height:1.6; margin-top:20px; }

.status { display:flex; justify-content:space-between; align-items:center; gap:16px; flex-wrap:wrap;
  border:1px solid var(--line); border-radius:12px; padding:14px 18px; margin:18px 0 16px; background:#fff; }
.status-main { display:flex; align-items:baseline; gap:14px; }
.attempt { font-family:var(--mono); font-size:11px; color:var(--ink-soft); text-transform:uppercase; letter-spacing:.05em; }
.verdict { font-family:var(--disp); font-weight:600; font-size:18px; }
.status-needs-correction { border-left:4px solid var(--red); }
.status-ready-to-submit { border-left:4px solid var(--moss); }
.status-submitted { border-left:4px solid var(--moss); background:#F0F6F2; }
.counts { display:flex; gap:18px; font-size:13px; color:var(--ink-soft); font-family:var(--mono); }

.card { background:#fff; border:1px solid var(--line); border-radius:12px; padding:18px; margin-bottom:16px; }
.ok-card { border-left:4px solid var(--moss); font-size:14px; }

table.findings { width:100%; border-collapse:collapse; font-size:13px; }
.findings th { text-align:left; font-family:var(--mono); font-size:10.5px; letter-spacing:.05em; text-transform:uppercase;
  color:var(--ink-soft); border-bottom:1px solid var(--line); padding:0 10px 7px 0; font-weight:500; }
.findings td { padding:10px 10px 10px 0; border-bottom:1px dotted var(--line); vertical-align:top; }
.findings td:first-child { white-space:nowrap; font-family:var(--mono); font-size:11px; }
.fix { color:var(--ink-soft); font-size:12px; }
.mono { font-family:var(--mono); font-size:12px; }
.dot { width:8px; height:8px; border-radius:50%; display:inline-block; margin-right:7px; }

.grid-table { font-family:var(--mono); font-size:12.5px; }
.gt-head, .gt-row { display:grid; grid-template-columns:1fr 1fr 1.4fr 1fr 1.6fr; gap:8px; align-items:center; }
.gt-head { font-size:10.5px; letter-spacing:.05em; text-transform:uppercase; color:var(--ink-soft);
  border-bottom:1px solid var(--line); padding-bottom:7px; margin-bottom:4px; }
.gt-row { padding:4px 0; border-bottom:1px dotted var(--line); }
.gt-row.bad { background:rgba(174,63,59,.05); }
.cell { font-family:var(--mono); font-size:12.5px; border:1px solid var(--line); border-radius:6px; padding:5px 8px; width:100%; color:var(--ink); background:#fff; }
.cell:focus-visible { outline:2px solid var(--moss); outline-offset:-1px; }
.cell-bad { border-color:var(--red); background:rgba(174,63,59,.04); }

.actions { display:flex; align-items:center; gap:12px; flex-wrap:wrap; }
.btn.submit { background:var(--moss); }
.btn.submit:hover { background:#256353; }
.accepted { font-size:13px; color:var(--moss); font-family:var(--mono); }

@media (max-width:680px) {
  .gt-head, .gt-row { grid-template-columns:.8fr .8fr 1.2fr .8fr 1.4fr; font-size:11px; }
}
`;
