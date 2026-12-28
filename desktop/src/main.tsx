import "./contextMenuPolicy";
import "./prepareDesktop";
import React from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { currentLanguage, mountLocalized } from "./i18n";
import "./style.css";
import "./typography.css";
import "./interface.css";
import "./select.css";
import "./checklist.css";
import "./shortcuts.css";
import "./performance.css";
import "./glass.css";
import "./glass-panels.css";
import "./glass-motion.css";
import "./valley.css";
import "./garden.css";
import "./aurora.css";
import "./aurora-desks.css";
import "./calendarInk.css";

mountLocalized(() => {
  createRoot(document.getElementById("root")!).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  );
}, currentLanguage());
