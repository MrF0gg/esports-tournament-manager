import React from "react";
import ReactDOM from "react-dom/client";
import "./index.css";
import App from "./App";

// same theme on the login pages as inside the app: the saved choice, else the computer's setting
if (!document.documentElement.getAttribute("data-theme")) {
  const stored = localStorage.getItem("esports-arena-theme");
  const prefersLight = window.matchMedia?.("(prefers-color-scheme: light)").matches;
  document.documentElement.setAttribute("data-theme", stored === "light" || stored === "dark" ? stored : prefersLight ? "light" : "dark");
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);