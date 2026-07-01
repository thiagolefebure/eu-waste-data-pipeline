import { useState, useMemo } from "react";
import {
  BarChart, Bar, XAxis, YAxis, ReferenceLine, Cell,
  Tooltip, LabelList, ResponsiveContainer,
} from "recharts";
import { DATA, TARGET, SEV_COLOR, statusOf } from "../data.js";
import { buildFactSheet } from "../factSheet.js";

const prefersReduced =
  typeof window !== "undefined" &&
  window.matchMedia &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export default function Dashboard() {
  const [year, setYear] = useState("2022");
  const [selectedGeo, setSelectedGeo] = useState("FR");

  const rows = useMemo(
    () => [...DATA[year]].sort((a, b) => b.rate - a.rate),
    [year]
  );
  const lookup = useMemo(() => {
    const m = {};
    DATA[year].forEach((r) => (m[r.name] = r));
    return m;
  }, [year]);

  const selected = DATA[year].find((r) => r.geo === selectedGeo) || rows[0];
  const prevYear = DATA["2020"].find((r) => r.geo === selected.geo);
  const trend = prevYear ? selected.rate - prevYear.rate : null;
  const gap = selected.rate - TARGET;
  const flags = DATA[year].filter((r) => r.qa && r.qa.length > 0);

  const downloadFactSheet = () => {
    buildFactSheet({
      name: selected.name, geo: selected.geo, rate: selected.rate,
      prevRate: prevYear ? prevYear.rate : null,
      target: TARGET, qa: selected.qa || [], year,
    }).save(`${selected.geo}_${year}_municipal-waste-fact-sheet.pdf`);
  };

  const QaTick = ({ x, y, payload }) => {
    const row = lookup[payload.value];
    const color = SEV_COLOR[statusOf(row || {})];
    return (
      <g transform={`translate(${x},${y})`}>
        <text x={-20} y={0} dy={4} textAnchor="end" className="ytick">
          {payload.value}
        </text>
        <circle cx={-9} cy={0} r={4} fill={color} />
      </g>
    );
  };

  return (
    <div className="wrap">
      <style>{CSS}</style>

      <header className="head">
        <p className="eyebrow">Waste Framework Directive · municipal waste monitoring</p>
        <h1>How far is each country from the recycling target?</h1>
        <p className="sub">
          Municipal preparing-for-reuse and recycling, measured against the EU target of{" "}
          <b>55% by 2025</b>. Every figure carries its data-quality status.
        </p>

        <div className="controls">
          <div className="toggle" role="tablist" aria-label="Reference year">
            {["2020", "2022"].map((y) => (
              <button
                key={y}
                role="tab"
                aria-selected={year === y}
                className={year === y ? "on" : ""}
                onClick={() => setYear(y)}
              >
                {y}
              </button>
            ))}
          </div>
          <div className="legend">
            <span><i style={{ background: "var(--moss)" }} />clean</span>
            <span><i style={{ background: "var(--amber)" }} />needs review</span>
            <span><i style={{ background: "var(--red)" }} />error</span>
          </div>
        </div>
      </header>

      <section className="chart" aria-label="Recycling rate by country versus target">
        <ResponsiveContainer width="100%" height={rows.length * 38 + 24}>
          <BarChart
            layout="vertical"
            data={rows}
            margin={{ top: 4, right: 44, bottom: 8, left: 12 }}
            barCategoryGap="22%"
          >
            <XAxis
              type="number"
              domain={[0, 80]}
              tickFormatter={(v) => `${v}%`}
              tick={{ fontSize: 11, fill: "var(--ink-soft)", fontFamily: "var(--mono)" }}
              axisLine={{ stroke: "var(--line)" }}
              tickLine={false}
            />
            <YAxis
              type="category"
              dataKey="name"
              width={150}
              tick={<QaTick />}
              axisLine={false}
              tickLine={false}
              interval={0}
            />
            <ReferenceLine
              x={TARGET}
              stroke="var(--ink)"
              strokeDasharray="4 4"
              strokeWidth={1.5}
              label={{
                value: "55% · 2025 target",
                position: "top",
                fill: "var(--ink)",
                fontSize: 11,
                fontFamily: "var(--mono)",
              }}
            />
            <Tooltip
              cursor={{ fill: "rgba(20,48,42,.04)" }}
              content={({ active, payload }) => {
                if (!active || !payload || !payload.length) return null;
                const r = payload[0].payload;
                const g = r.rate - TARGET;
                return (
                  <div className="tip">
                    <strong>{r.name}</strong>
                    <span>{r.rate}% recycled</span>
                    <span className={g >= 0 ? "good" : "bad"}>
                      {g >= 0 ? `+${g}` : g} pp vs target
                    </span>
                  </div>
                );
              }}
            />
            <Bar
              dataKey="rate"
              radius={[0, 3, 3, 0]}
              isAnimationActive={!prefersReduced}
              onClick={(d) => setSelectedGeo(d.geo)}
              cursor="pointer"
            >
              {rows.map((r) => (
                <Cell
                  key={r.geo}
                  fill={r.rate >= TARGET ? "var(--moss)" : "var(--clay)"}
                  fillOpacity={r.geo === selected.geo ? 1 : 0.82}
                />
              ))}
              <LabelList
                dataKey="rate"
                position="right"
                formatter={(v) => `${v}%`}
                style={{ fill: "var(--ink-soft)", fontSize: 11, fontFamily: "var(--mono)" }}
              />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </section>

      <section className="grid">
        <article className="card detail">
          <p className="eyebrow">Selected · {year}</p>
          <h2>{selected.name}</h2>
          <div className="stat">
            <span className="big">{selected.rate}%</span>
            <span className="unit">recycled</span>
          </div>
          <dl>
            <div>
              <dt>Gap to target</dt>
              <dd className={gap >= 0 ? "good" : "bad"}>
                {gap >= 0 ? `+${gap}` : gap} pp{gap >= 0 ? " · on track" : " · behind"}
              </dd>
            </div>
            <div>
              <dt>Share not recycled</dt>
              <dd>{100 - selected.rate}%</dd>
            </div>
            <div>
              <dt>Change since 2020</dt>
              <dd className={trend >= 0 ? "good" : "bad"}>
                {trend === null ? "—" : `${trend >= 0 ? "+" : ""}${trend} pp`}
              </dd>
            </div>
          </dl>
          <div className="findings">
            {selected.qa && selected.qa.length ? (
              selected.qa.map((f, i) => (
                <p key={i} className="finding">
                  <b style={{ color: SEV_COLOR[f.severity] }}>{f.severity}</b>{" "}
                  <span className="rule">{f.rule}</span> — {f.msg}
                </p>
              ))
            ) : (
              <p className="finding muted">No data-quality flags.</p>
            )}
          </div>
          <button className="btn" onClick={downloadFactSheet}>
            Download fact sheet (PDF)
          </button>
          <p className="hint">Click any bar to inspect a country.</p>
        </article>

        <article className="card qa">
          <p className="eyebrow">Data-quality flags · {year}</p>
          <h2>{flags.length} record{flags.length === 1 ? "" : "s"} need attention</h2>
          {flags.length === 0 ? (
            <p className="finding muted">All reported records passed validation.</p>
          ) : (
            <table>
              <thead>
                <tr><th>Country</th><th>Severity</th><th>Rule</th></tr>
              </thead>
              <tbody>
                {flags.map((r) =>
                  r.qa.map((f, i) => (
                    <tr
                      key={r.geo + i}
                      onClick={() => setSelectedGeo(r.geo)}
                      tabIndex={0}
                      onKeyDown={(e) => e.key === "Enter" && setSelectedGeo(r.geo)}
                    >
                      <td>{r.name}</td>
                      <td>
                        <span className="dot" style={{ background: SEV_COLOR[f.severity] }} />
                        {f.severity}
                      </td>
                      <td className="rule">{f.rule}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
          <p className="hint">
            These are returned to the reporting authority as a machine-readable QA report.
          </p>
        </article>
      </section>

      <footer className="foot">
        <span>
          Figures illustrative, shaped from published EEA ranges — not official values.
        </span>
        <span>
          Source model: Eurostat <code>env_wasmun</code> · WFD targets 55/60/65% (2025/30/35).
        </span>
      </footer>
    </div>
  );
}

const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;600;700&family=Inter:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500&display=swap');

.wrap {
  --paper: #F2F4F0;
  --ink: #14302A;
  --ink-soft: #4A6258;
  --moss: #2F7A66;
  --clay: #C26B3C;
  --amber: #D6A23E;
  --red: #AE3F3B;
  --line: rgba(20,48,42,.14);
  --disp: 'Space Grotesk', system-ui, sans-serif;
  --body: 'Inter', system-ui, sans-serif;
  --mono: 'IBM Plex Mono', ui-monospace, monospace;
  max-width: 960px;
  margin: 0 auto;
  padding: 32px 24px 40px;
  background: var(--paper);
  color: var(--ink);
  font-family: var(--body);
  -webkit-font-smoothing: antialiased;
}
.wrap * { box-sizing: border-box; }

.eyebrow {
  font-family: var(--mono);
  font-size: 11px;
  letter-spacing: .06em;
  text-transform: uppercase;
  color: var(--ink-soft);
  margin: 0 0 10px;
}
.head h1 {
  font-family: var(--disp);
  font-weight: 700;
  font-size: clamp(26px, 4.4vw, 38px);
  line-height: 1.08;
  letter-spacing: -.01em;
  margin: 0 0 12px;
  max-width: 18ch;
}
.sub { font-size: 15px; line-height: 1.55; color: var(--ink-soft); max-width: 56ch; margin: 0; }
.sub b { color: var(--ink); }

.controls {
  display: flex; align-items: center; justify-content: space-between;
  gap: 16px; flex-wrap: wrap; margin: 22px 0 8px;
}
.toggle { display: inline-flex; border: 1px solid var(--line); border-radius: 8px; overflow: hidden; }
.toggle button {
  font-family: var(--mono); font-size: 13px; padding: 7px 16px;
  background: transparent; border: 0; color: var(--ink-soft); cursor: pointer;
}
.toggle button.on { background: var(--ink); color: var(--paper); }
.toggle button:focus-visible { outline: 2px solid var(--moss); outline-offset: -2px; }
.legend { display: flex; gap: 16px; font-size: 12px; color: var(--ink-soft); }
.legend span { display: inline-flex; align-items: center; gap: 6px; }
.legend i { width: 9px; height: 9px; border-radius: 50%; display: inline-block; }

.chart {
  background: #fff; border: 1px solid var(--line); border-radius: 12px;
  padding: 18px 8px 8px; margin: 16px 0 20px;
}
.ytick { font-family: var(--body); font-size: 12.5px; fill: var(--ink); }

.tip {
  background: var(--ink); color: var(--paper); border-radius: 8px;
  padding: 8px 11px; font-size: 12px; display: grid; gap: 2px; font-family: var(--mono);
}
.tip strong { font-family: var(--disp); font-size: 13px; }
.tip .good { color: #9BD6BE; } .tip .bad { color: #E7A98B; }

.grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
.card { background: #fff; border: 1px solid var(--line); border-radius: 12px; padding: 20px; }
.card h2 { font-family: var(--disp); font-weight: 600; font-size: 20px; margin: 2px 0 10px; }
.stat { display: flex; align-items: baseline; gap: 8px; margin-bottom: 14px; }
.big { font-family: var(--disp); font-weight: 700; font-size: 44px; line-height: 1; }
.unit { font-size: 13px; color: var(--ink-soft); }
.detail dl { display: grid; gap: 10px; margin: 0 0 14px; }
.detail dl div { display: flex; justify-content: space-between; align-items: baseline;
  border-bottom: 1px dotted var(--line); padding-bottom: 8px; }
.detail dt { font-size: 13px; color: var(--ink-soft); }
.detail dd { margin: 0; font-family: var(--mono); font-size: 14px; }
.good { color: var(--moss); } .bad { color: var(--clay); }

.findings { display: grid; gap: 8px; margin-bottom: 14px; }
.finding { font-size: 12.5px; line-height: 1.5; margin: 0; color: var(--ink); }
.finding b { font-family: var(--mono); font-size: 11px; letter-spacing: .04em; }
.finding.muted { color: var(--ink-soft); }
.rule { font-family: var(--mono); font-size: 11.5px; color: var(--ink-soft); }

.btn {
  font-family: var(--mono); font-size: 12.5px; cursor: pointer;
  background: var(--ink); color: var(--paper); border: 0; border-radius: 8px;
  padding: 10px 16px; width: 100%;
}
.btn:hover { background: #0e2620; }
.btn:focus-visible { outline: 2px solid var(--moss); outline-offset: 2px; }

.qa table { width: 100%; border-collapse: collapse; font-size: 13px; }
.qa th { text-align: left; font-family: var(--mono); font-size: 10.5px; letter-spacing: .05em;
  text-transform: uppercase; color: var(--ink-soft); border-bottom: 1px solid var(--line);
  padding: 0 8px 7px 0; font-weight: 500; }
.qa td { padding: 9px 8px 9px 0; border-bottom: 1px dotted var(--line); }
.qa tbody tr { cursor: pointer; }
.qa tbody tr:hover { background: rgba(20,48,42,.03); }
.qa tbody tr:focus-visible { outline: 2px solid var(--moss); outline-offset: -2px; }
.dot { width: 8px; height: 8px; border-radius: 50%; display: inline-block; margin-right: 7px; }

.hint { font-size: 11.5px; color: var(--ink-soft); margin: 14px 0 0; font-style: italic; }

.foot {
  display: flex; justify-content: space-between; gap: 16px; flex-wrap: wrap;
  margin-top: 26px; padding-top: 14px; border-top: 1px solid var(--line);
  font-size: 11px; color: var(--ink-soft); font-family: var(--mono);
}
.foot code { color: var(--ink); }

@media (max-width: 680px) {
  .grid { grid-template-columns: 1fr; }
  .controls { flex-direction: column; align-items: flex-start; }
}
`;
