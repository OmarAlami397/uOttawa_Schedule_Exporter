import { afterEach, expect, vi } from "vitest";
import { exportToIcs } from "../../src/services/ics-export.js";

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

export function mockScheduleTab(pageType, rows) {
  const tab = { id: 42, url: "https://uozone.uottawa.ca/schedule" };
  const query = vi.fn().mockResolvedValue([tab]);
  const getElementById = vi.fn()
    .mockReturnValueOnce(null)
    .mockImplementation((id) => id === "app_label" ? { innerText: pageType } : null);
  const executeScript = vi.fn()
    .mockImplementationOnce(async ({ func }) => [
      { frameId: 0, result: func() },
      { frameId: 3, result: func() },
    ])
    .mockResolvedValueOnce([{ frameId: 0, result: [] }, { frameId: 3, result: rows }]);

  vi.stubGlobal("document", { getElementById });
  vi.stubGlobal("chrome", { tabs: { query }, scripting: { executeScript } });
  vi.spyOn(console, "log").mockImplementation(() => {});
  return { query, executeScript };
}

export function mockCalendarDownload() {
  vi.useFakeTimers();
  const link = { click: vi.fn() };
  const createObjectURL = vi.spyOn(URL, "createObjectURL");
  const createElement = vi.fn().mockReturnValue(link);
  vi.stubGlobal("document", {
    createElement,
    body: { appendChild: vi.fn(), removeChild: vi.fn() },
  });
  return { link, createObjectURL, createElement };
}

export async function captureCalendarExport(data, pageType, filename) {
  const { link, createObjectURL, createElement } = mockCalendarDownload();
  const eventCount = exportToIcs(data, pageType, { filename });
  vi.runOnlyPendingTimers();

  expect(createElement).toHaveBeenCalledWith("a");
  expect(link.click).toHaveBeenCalledTimes(1);
  expect(link.download).toBe(filename);
  expect(createObjectURL).toHaveBeenCalledTimes(1);
  expect(link.href).toBe(createObjectURL.mock.results[0].value);
  const [[blob]] = createObjectURL.mock.calls;
  expect(blob.type).toBe("text/calendar;charset=utf-8");
  const calendar = await blob.text();
  expect(calendar).toMatch(/^BEGIN:VCALENDAR\r\nVERSION:2\.0\r\n/);
  expect(calendar).toMatch(/\r\nEND:VCALENDAR$/);

  const events = [...calendar.matchAll(/BEGIN:VEVENT\r\n([\s\S]*?)\r\nEND:VEVENT/g)]
    .map(([, event]) => event.split("\r\n"));
  expect(eventCount).toBe(events.length);
  return events;
}
