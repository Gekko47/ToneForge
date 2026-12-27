import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  AnnouncementProvider,
  useShellAnnouncer,
} from "../../../../src/taskpane/shell/announcementContext";

let say: (message: string) => void = () => undefined;
function Surface() {
  say = useShellAnnouncer();
  return null;
}
const region = () => document.querySelector('[data-shell-announcement="true"]');
const speak = (message: string) =>
  act(() => {
    say(message);
    vi.advanceTimersByTime(1000);
  });

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  Reflect.deleteProperty(document, "ariaNotify");
});

it("speaks through ariaNotify where the host has it, and silences the region", () => {
  const ariaNotify = vi.fn((message: string) => message);
  Object.defineProperty(document, "ariaNotify", { configurable: true, value: ariaNotify });
  render(
    <AnnouncementProvider>
      <Surface />
    </AnnouncementProvider>,
  );
  expect(ariaNotify).not.toHaveBeenCalled();
  speak("Changed 1 place, tracked in Word.");
  speak("Changed 1 place, tracked in Word.");
  expect(ariaNotify.mock.calls).toEqual([
    ["Changed 1 place, tracked in Word."],
    ["Changed 1 place, tracked in Word."],
  ]);
  expect(region()).toHaveAttribute("aria-live", "off");
});

it("uses the polite region elsewhere, and says the same words again", () => {
  render(
    <AnnouncementProvider>
      <Surface />
    </AnnouncementProvider>,
  );
  speak("Changed 1 place, tracked in Word.");
  const first = region()?.firstChild;
  speak("Changed 1 place, tracked in Word.");
  expect(region()).toHaveAttribute("aria-live", "polite");
  expect(region()).toHaveTextContent("Changed 1 place, tracked in Word.");
  expect(region()?.firstChild).not.toBe(first);
});
