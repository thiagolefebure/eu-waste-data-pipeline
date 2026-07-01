import { jsPDF } from "jspdf";

/*
 * One-page country fact sheet for municipal waste recycling.
 * Pure vector/text drawing (no canvas), so the SAME function runs client-side
 * in the dashboard (button -> .save()) and headless in Node (script -> file).
 *
 * Text is sanitised to Latin-1 because jsPDF's built-in fonts (Helvetica/
 * Courier) lack exotic Unicode glyphs - mirrors WindSound's sanitizePdf().
 */

const INK = [20, 48, 42];
const INKSOFT = [74, 98, 88];
const MOSS = [47, 122, 102];
const CLAY = [194, 107, 60];
const AMBER = [214, 162, 62];
const RED = [174, 63, 59];
const LINE = [210, 217, 210];
const TRACK = [228, 232, 227];
const SEV = { OK: MOSS, WARNING: AMBER, ERROR: RED };

function sanitize(s) {
  return String(s)
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/[^\x00-\xFF]/g, ""); // drop anything outside Latin-1
}

export function buildFactSheet({
  name, geo, rate, prevRate = null, target = 55, qa = [], year, illustrative = true,
}) {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const W = 210, H = 297, M = 18, cw = W - 2 * M;
  const onTrack = rate >= target;
  const gap = Math.round(rate - target);
  const trend = prevRate == null ? null : Math.round(rate - prevRate);
  let y = 22;

  // Eyebrow
  doc.setFont("helvetica", "normal").setFontSize(8).setTextColor(...INKSOFT);
  doc.text(sanitize(`WASTE FRAMEWORK DIRECTIVE  ·  MUNICIPAL WASTE  ·  ${year}`), M, y);
  y += 9;

  // Title
  doc.setFont("helvetica", "bold").setFontSize(28).setTextColor(...INK);
  doc.text(sanitize(name), M, y);
  const nameW = doc.getTextWidth(sanitize(name));
  doc.setFont("helvetica", "normal").setFontSize(11).setTextColor(...INKSOFT);
  doc.text(sanitize(geo), M + nameW + 4, y);
  y += 8;
  doc.setDrawColor(...LINE).setLineWidth(0.4).line(M, y, W - M, y);
  y += 14;

  // Headline stat
  doc.setFont("helvetica", "bold").setFontSize(46).setTextColor(...(onTrack ? MOSS : CLAY));
  const big = `${rate}%`;
  doc.text(big, M, y);
  const bigW = doc.getTextWidth(big);
  doc.setFont("helvetica", "normal").setFontSize(11).setTextColor(...INKSOFT);
  doc.text("municipal waste recycled", M + bigW + 5, y - 1);
  doc.setTextColor(...(onTrack ? MOSS : CLAY));
  doc.text(onTrack ? "On track to the 2025 target" : "Behind the 2025 target", M + bigW + 5, y + 5);
  y += 12;

  // Progress bar (0-80% scale, matches the dashboard)
  const scale = 80, barH = 7;
  doc.setFillColor(...TRACK).rect(M, y, cw, barH, "F");
  doc.setFillColor(...(onTrack ? MOSS : CLAY)).rect(M, y, (cw * Math.min(rate, scale)) / scale, barH, "F");
  const tx = M + (cw * target) / scale;
  doc.setDrawColor(...INK).setLineWidth(0.6).line(tx, y - 2.5, tx, y + barH + 2.5);
  doc.setFont("helvetica", "normal").setFontSize(7.5).setTextColor(...INK);
  doc.text(`${target}% target`, tx + 1.5, y - 3.2);
  doc.setFontSize(7).setTextColor(...INKSOFT);
  doc.text("0%", M, y + barH + 4.5);
  doc.text(`${scale}%`, W - M, y + barH + 4.5, { align: "right" });
  y += barH + 13;

  // Key figures
  const figs = [
    ["Gap to target", `${gap >= 0 ? "+" : ""}${gap} pp`, gap >= 0 ? MOSS : CLAY],
    ["Share not recycled", `${100 - rate}%`, INK],
    ["Change since 2020", trend == null ? "-" : `${trend >= 0 ? "+" : ""}${trend} pp`,
      trend == null ? INKSOFT : trend >= 0 ? MOSS : CLAY],
  ];
  doc.setFontSize(9.5);
  for (const [k, v, c] of figs) {
    doc.setFont("helvetica", "normal").setTextColor(...INKSOFT);
    doc.text(sanitize(k), M, y);
    doc.setFont("helvetica", "bold").setTextColor(...c);
    doc.text(sanitize(v), W - M, y, { align: "right" });
    doc.setDrawColor(...LINE).setLineWidth(0.2).line(M, y + 2.6, W - M, y + 2.6);
    y += 8.5;
  }
  y += 7;

  // Data quality
  doc.setFont("helvetica", "bold").setFontSize(11).setTextColor(...INK);
  doc.text("Data quality", M, y);
  y += 2;
  doc.setDrawColor(...LINE).setLineWidth(0.4).line(M, y, M + 27, y);
  y += 8;
  doc.setFontSize(9);
  if (qa && qa.length) {
    for (const f of qa) {
      const col = SEV[f.severity] || INKSOFT;
      doc.setFillColor(...col).circle(M + 1.4, y - 1.4, 1.4, "F");
      doc.setFont("helvetica", "bold").setTextColor(...col);
      doc.text(sanitize(f.severity), M + 5, y);
      const sevW = doc.getTextWidth(sanitize(f.severity));
      doc.setFont("helvetica", "normal").setTextColor(...INKSOFT);
      doc.text(sanitize(f.rule), M + 5 + sevW + 3, y);
      const lines = doc.splitTextToSize(sanitize(f.msg), cw - 6);
      doc.setTextColor(...INK).text(lines, M + 5, y + 5);
      y += 5 + lines.length * 4.6 + 4;
    }
  } else {
    doc.setFont("helvetica", "normal").setTextColor(...INKSOFT);
    doc.text("All reported records passed validation.", M, y);
  }

  // Footer
  let fy = H - 26;
  doc.setDrawColor(...LINE).setLineWidth(0.4).line(M, fy, W - M, fy);
  fy += 5;
  doc.setFont("courier", "normal").setFontSize(7).setTextColor(...INKSOFT);
  if (illustrative) {
    doc.text(sanitize("Figures illustrative, shaped from published EEA ranges - not official values."), M, fy);
    fy += 4;
  }
  doc.text(sanitize("Source model: Eurostat env_wasmun  ·  WFD targets 55/60/65% (2025/30/35)."), M, fy);
  fy += 4;
  doc.text(sanitize(`Generated ${new Date().toISOString().slice(0, 10)}  ·  EU waste data reporting pipeline`), M, fy);

  return doc;
}
