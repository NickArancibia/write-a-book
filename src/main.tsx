import React from "react";
import ReactDOM from "react-dom/client";
import "./ui/fonts";
import "./ui/tokens.css";
import "./ui/components.css";
import "./styles/index.css";
import App from "./App";
import { applyTheme } from "./ui/theme";
import { useLightMode } from "./hooks/useLightMode";

// Development parameters in the hash: #preview&mode=light&lang=en
const params = new URLSearchParams(location.hash.slice(1).split("&").filter((p) => p.includes("=")).join("&"));
if (import.meta.env.DEV && params.has("mode")) useLightMode.setState({ on: params.get("mode") !== "dark" });
applyTheme();

if (import.meta.env.DEV && location.hash.startsWith("#preview")) {
  const { seedPreview } = await import("./dev/preview");
  await seedPreview(params.get("view"), params.get("lang"));
}

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
