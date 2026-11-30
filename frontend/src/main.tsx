import React from "react";
import ReactDOM from "react-dom/client";
import "./index.css";
import App from "./App";

if (!document.documentElement.getAttribute("data-theme")) {
  document.documentElement.setAttribute("data-theme", "dark");
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);