import { expect, test, vi } from "vitest";
import { exportToIcs } from "../src/services/ics-export.js";
import { CLASS_PAGE } from "../src/state/review-state.js";
import { captureCalendarExport, mockCalendarDownload } from "./helpers/extension-boundaries.js";
import { classRow } from "./helpers/schedule-fixtures.js";

test("skips the download when there are no exportable events", () => {
  const { link, createObjectURL, createElement } = mockCalendarDownload();
  vi.spyOn(console, "error").mockImplementation(() => {});

  expect(exportToIcs([], CLASS_PAGE)).toBe(0);
  expect(exportToIcs([classRow({ startDate: "02/29/2027" })], CLASS_PAGE)).toBe(0);
  expect(createObjectURL).not.toHaveBeenCalled();
  expect(createElement).not.toHaveBeenCalled();
  expect(link.click).not.toHaveBeenCalled();
});

test("exports the valid class beside a class with an unusable date", async () => {
  const data = [
    classRow({ courseCode: "FIC 1202-A01", endDate: "02/30/2026" }),
    classRow(),
  ];
  const events = await captureCalendarExport(data, CLASS_PAGE, "classes.ics");
  expect(events).toEqual([
    expect.arrayContaining([
      "SUMMARY:FIC 1101-A01 (Lecture)",
      "DTSTART:20260306T090000",
      "RRULE:FREQ=WEEKLY;UNTIL=20260320T235900;BYDAY=FR",
    ]),
  ]);
});

test("escapes punctuation and a line break in ICS text fields", async () => {
  const row = classRow({
    courseName: "Maps, Routes; Design",
    room: "Demo Hall, Wing A; Level 2\\East\nDoor 4",
  });
  const events = await captureCalendarExport([row], CLASS_PAGE, "classes.ics");
  expect(events).toEqual([
    expect.arrayContaining([
      "DESCRIPTION:Maps\\, Routes\\; Design\\nInstructor: Alex Example",
      "LOCATION:Demo Hall\\, Wing A\\; Level 2\\\\East\\nDoor 4",
    ]),
  ]);
});
