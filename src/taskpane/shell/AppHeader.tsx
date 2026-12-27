import React, { useEffect, useRef, useState } from "react";
import { Button } from "@fluentui/react-components";
import { Dismiss24Regular, Navigation24Regular } from "@fluentui/react-icons";
import { PLACES, placeOf, type TaskPaneDestination } from "../routes";
import PlaceTabs from "./PlaceTabs";

interface AppHeaderProps {
  activePage: TaskPaneDestination;
  onNavigate: (destination: TaskPaneDestination) => void;
  /**
   * The pane-specific header content, rendered by the caller.
   *
   * The brand lockup that used to live here — the ToneForge h1, the active
   * profile, the last scan — is removed (ADR-0138). The page title and its
   * metadata now live in a `PaneHeader` the caller renders, so the header
   * carries pane-specific information rather than a redundant product name.
   */
  paneHeader?: React.ReactNode | undefined;
}

export default function AppHeader({
  activePage,
  onNavigate,
  paneHeader,
}: AppHeaderProps): React.ReactNode {
  const [isOpen, setIsOpen] = useState(false);
  const triggerRef = useRef<HTMLDivElement | null>(null);
  const drawerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    function closeOnEscape(event: KeyboardEvent): void {
      if (event.key === "Escape") closeAndRestoreFocus();
    }
    function closeOnOutsideClick(event: MouseEvent): void {
      const target = event.target;
      if (target instanceof Node && !drawerRef.current?.contains(target)) {
        closeAndRestoreFocus();
      }
    }
    document.addEventListener("keydown", closeOnEscape);
    document.addEventListener("mousedown", closeOnOutsideClick);
    drawerRef.current?.querySelector<HTMLElement>("button")?.focus();
    return () => {
      document.removeEventListener("keydown", closeOnEscape);
      document.removeEventListener("mousedown", closeOnOutsideClick);
    };
  }, [isOpen]);

  function closeAndRestoreFocus(): void {
    setIsOpen(false);
    window.setTimeout(() => triggerRef.current?.querySelector("button")?.focus(), 0);
  }

  function navigate(destination: TaskPaneDestination): void {
    closeAndRestoreFocus();
    onNavigate(destination);
  }

  return (
    <header className="tf-app-header">
      <div ref={triggerRef}>
        <Button
          appearance="subtle"
          size="small"
          icon={<Navigation24Regular />}
          title="Open navigation"
          aria-label="Open navigation"
          aria-expanded={isOpen}
          onClick={() => setIsOpen(true)}
        />
      </div>
      <div>
        {paneHeader}
        <PlaceTabs page={activePage} onNavigate={onNavigate} />
      </div>
      {isOpen && (
        <div
          className="tf-nav-overlay"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeAndRestoreFocus();
          }}
        >
          <div
            ref={drawerRef}
            className="tf-nav-panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="tf-navigation-title"
            onKeyDown={(event) => {
              if (event.key === "Escape") closeAndRestoreFocus();
              if (event.key === "Tab") {
                const focusable = Array.from(
                  drawerRef.current?.querySelectorAll<HTMLElement>(
                    "button:not([disabled]), [href], [tabindex]",
                  ) ?? [],
                );
                const first = focusable[0];
                const last = focusable[focusable.length - 1];
                if (event.shiftKey && document.activeElement === first && last) {
                  event.preventDefault();
                  last.focus();
                } else if (!event.shiftKey && document.activeElement === last && first) {
                  event.preventDefault();
                  first.focus();
                }
              }
            }}
          >
            <header className="tf-nav-panel-header">
              <h2 id="tf-navigation-title">ToneForge navigation</h2>
              <Button
                appearance="subtle"
                icon={<Dismiss24Regular />}
                title="Close navigation"
                aria-label="Close navigation"
                onClick={closeAndRestoreFocus}
              />
            </header>
            <nav aria-label="Task pane navigation" className="tf-nav-drawer">
              {PLACES.map((place) => {
                const isHere = place === placeOf(activePage);
                return (
                  <Button
                    key={place.key}
                    appearance="subtle"
                    className={isHere ? "is-active" : undefined}
                    aria-current={isHere ? "page" : undefined}
                    onClick={() => navigate(place.routes[0].key)}
                  >
                    {place.label}
                  </Button>
                );
              })}
            </nav>
          </div>
        </div>
      )}
    </header>
  );
}
