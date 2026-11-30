import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import App from "./App.tsx"
import "./index.css"

const root = document.getElementById("root")
if (!root) throw new Error("Chybí #root")

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    const base = import.meta.env.BASE_URL || "/"
    navigator.serviceWorker.register(`${base}sw.js`, { scope: base }).catch(() => {
      // The calculator still runs; offline cache is best-effort.
    })
  })
}
