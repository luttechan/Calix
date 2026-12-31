import "./contextMenuPolicy";
import React from "react";
import { createRoot } from "react-dom/client";
import { ReminderWindow } from "./ReminderWindow";
import { mountLocalized } from "./i18n";
import "./style.css";
import "./typography.css";
import "./interface.css";
import "./reminder.css";
import { restoreMotionPreference } from "./motion";
import { followWindowAppearance } from "./glassWindows";
import "./glass-accessories.css";
restoreMotionPreference();
followWindowAppearance();
mountLocalized(() => {
  createRoot(document.getElementById("root")!).render(
    <React.StrictMode>
      <ReminderWindow />
    </React.StrictMode>,
  );
});
