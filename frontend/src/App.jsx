import { useState } from "react";
import Dashboard from "./views/Dashboard.jsx";
import ReporterTool from "./views/ReporterTool.jsx";
import MetadataExplorer from "./views/MetadataExplorer.jsx";

const VIEWS = {
  dashboard: { label: "Indicators dashboard", component: Dashboard },
  reporter: { label: "Reporter validation", component: ReporterTool },
  metadata: { label: "Metadata & lineage", component: MetadataExplorer },
};

export default function App() {
  const [view, setView] = useState("dashboard");
  const Active = VIEWS[view].component;

  return (
    <div className="shell">
      <style>{NAV_CSS}</style>
      <nav className="topnav">
        <span className="brand">EU Waste Data Reporting</span>
        <div className="tabs">
          {Object.entries(VIEWS).map(([k, v]) => (
            <button
              key={k}
              className={view === k ? "on" : ""}
              onClick={() => setView(k)}
            >
              {v.label}
            </button>
          ))}
        </div>
      </nav>
      <Active />
    </div>
  );
}

const NAV_CSS = `
@import url('https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@600;700&family=IBM+Plex+Mono:wght@400;500&display=swap');
.shell { background:#F2F4F0; min-height:100vh; }
.topnav {
  display:flex; align-items:center; justify-content:space-between; gap:16px; flex-wrap:wrap;
  max-width:960px; margin:0 auto; padding:18px 24px 0;
}
.brand { font-family:'Space Grotesk',system-ui,sans-serif; font-weight:700; font-size:15px; color:#14302A; }
.tabs { display:inline-flex; border:1px solid rgba(20,48,42,.14); border-radius:9px; overflow:hidden; }
.tabs button {
  font-family:'IBM Plex Mono',ui-monospace,monospace; font-size:12.5px; padding:8px 15px;
  background:transparent; border:0; color:#4A6258; cursor:pointer;
}
.tabs button.on { background:#14302A; color:#F2F4F0; }
.tabs button:focus-visible { outline:2px solid #2F7A66; outline-offset:-2px; }
`;
