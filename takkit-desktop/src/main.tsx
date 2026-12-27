import React from "react";
import ReactDOM from "react-dom/client";
import "./index.css";
import App from "./App";
import TrayPopover from "./TrayPopover";

const isTrayMode = window.location.search.includes("mode=tray");

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    {isTrayMode ? <TrayPopover /> : <App />}
  </React.StrictMode>
);
