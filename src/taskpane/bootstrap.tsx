/**
 * Mounting the task pane, for whichever page was loaded.
 *
 * **One pane, two pages.** `taskpane.html` and `semantic.html` are two pages of
 * the same pane, distinguished only by the `TaskpaneId` they share and the
 * `SourceLocation` each names (ADR-0109). This module is the single place either
 * entry mounts from: a second copy would be a second place for the error
 * boundary, the icon registration, and the root element to drift \u2014 and
 * duplicated bootstrap code is the same class of mistake that produced two panes
 * in the first place.
 */

import React from "react";
import ReactDOM from "react-dom/client";
import { ErrorBoundary } from "react-error-boundary";
import App from "./App";
import "./taskpane.css";
import type { PaneInitialPage } from "./shell/PaneRouter";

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

function mount(initialPage?: PaneInitialPage): void {
  const rootEl = document.getElementById("root");
  if (!rootEl) {
    document.body.innerHTML = '<div id="root"></div>';
    return mount(initialPage);
  }
  const root = ReactDOM.createRoot(rootEl);
  root.render(
    <React.StrictMode>
      <ErrorBoundary fallbackRender={renderFallback}>
        {/* Conditional, because this project sets `exactOptionalPropertyTypes`:
            an explicit `undefined` is not an absent prop, and the default is what
            makes the ordinary pane land on the landing page. */}
        {initialPage === undefined ? <App /> : <App initialPage={initialPage} />}
      </ErrorBoundary>
    </React.StrictMode>,
  );
}

/**
 * Mount the pane, on the landing page unless a page is named.
 *
 * The page is not optional in practice: `semantic.html` exists precisely because
 * the context menu is a task pane command, runs no JavaScript of ours, and so
 * cannot ask an already-open pane to navigate. The page it loads is the
 * instruction (ADR-0109).
 */
export function start(initialPage?: PaneInitialPage): void {
  if (document.readyState === "loading") {
    // Wrapped rather than passed directly: `mount` takes a page, and an event
    // listener is handed an `Event`, so passing it bare would feed the event to
    // the page parameter.
    document.addEventListener("DOMContentLoaded", () => mount(initialPage));
    return;
  }
  mount(initialPage);
}
