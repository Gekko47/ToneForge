/** Mounting the task pane. */

import React from "react";
import ReactDOM from "react-dom/client";
import { ErrorBoundary } from "react-error-boundary";
import App from "./App";
import "./taskpane.css";

/*
 * The ResizeObserver loop error is a benign browser warning, not a real
 * failure. It fires as a `window` `error` event when a ResizeObserver
 * callback triggers a layout change that the observer cannot deliver in the
 * same frame — common with Fluent v9 components that observe their own
 * reflow. The dev overlay surfaces it as an uncaught runtime error, so we
 * filter only that specific signal here. Any other error event is left
 * alone.
 */
/*
 * Suppress two benign dev-overlay noise sources, both originating outside
 * ToneForge code:
 *
 * 1. **ResizeObserver loop** — Fluent v9 components observe their own reflow.
 * 2. **Office.js unload deprecation** — `word-win32-16.01.js:25` uses the
 *    deprecated `unload` event listener internally. This is Microsoft's own
 *    code loaded from the CDN; we cannot patch it. Our cleanup already uses
 *    the supported `removeHandlerAsync` Word API (documentObserver.ts), so
 *    this warning is informational only and would otherwise surface as an
 *    uncaught runtime error in the dev overlay.
 *
 * Any other error event is left alone.
 */
window.addEventListener(
  "error",
  (event) => {
    if (
      event.message.includes("ResizeObserver loop completed with undelivered notifications") ||
      event.message.includes("ResizeObserver loop limit exceeded") ||
      event.message.includes("'unload' is deprecated") ||
      event.message.includes("'beforeunload' is deprecated")
    ) {
      event.stopImmediatePropagation();
    }
  },
  true,
);

function renderFallback(): React.ReactNode {
  return (
    <main role="alert" className="tf-debug-warning">
      <p>
        <strong>ToneForge could not render this pane.</strong>
      </p>
      <p>
        Save any open work in Word, close this task pane, then reopen ToneForge from the ribbon to
        reload the add-in.
      </p>
    </main>
  );
}

function mount(): void {
  const rootEl = document.getElementById("root");
  if (!rootEl) {
    document.body.innerHTML = '<div id="root"></div>';
    return mount();
  }
  const root = ReactDOM.createRoot(rootEl);
  root.render(
    <React.StrictMode>
      <ErrorBoundary fallbackRender={renderFallback}>
        <App />
      </ErrorBoundary>
    </React.StrictMode>,
  );
}

/** Mount the pane once the page is ready. */
export function start(): void {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mount);
    return;
  }
  mount();
}
