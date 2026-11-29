import { expect, test } from "vitest";
import { parseClassTable } from "../src/parsers/class-parser.js";
import { buildWeekPreview, preparePreview } from "../src/services/schedule-preview.js";
import { findSchedulePage } from "../src/services/schedule-page.js";
import {
  CLASS_PAGE,
  createReview,
  eventsWithCourseNames,
  reviewReducer,
  toExportData,
  validateReview,
} from "../src/state/review-state.js";
import { captureCalendarExport, mockScheduleTab } from "./helpers/extension-boundaries.js";
import { classRow } from "./helpers/schedule-fixtures.js";

test("reads class meetings, previews course edits, and exports weekly series", async () => {
  const { query, executeScript } = mockScheduleTab("My Class Schedule", [
    classRow(),
    classRow({ courseCode: "FIC 1101-B01", component: "Lab", componentDay: "Wednesday" }),
  ]);
  const page = await findSchedulePage();
  expect(page).toEqual({ tabId: 42, pageType: CLASS_PAGE });
  const data = await parseClassTable();
  expect(query).toHaveBeenCalledWith({ active: true, currentWindow: true });
  expect(executeScript.mock.calls.map(([request]) => request.target)).toEqual([
    { tabId: 42, allFrames: true },
    { tabId: 42, allFrames: true },
  ]);

  const review = createReview(data, page.pageType);
  expect(review.courses).toMatchObject([{ code: "FIC 1101", courseName: "Maps and Measurements" }]);
  const [course] = review.courses;
  const [lecture] = review.events;
  const renamed = reviewReducer(review, {
    type: "edit-course", id: course.id, field: "courseName", value: "Digital Cartography",
  });
  const edited = reviewReducer(renamed, {
    type: "edit", id: lecture.id, field: "room", value: "Demo Hall 202",
  });
  expect(validateReview(edited, page.pageType)).toEqual([]);

  const preview = preparePreview(eventsWithCourseNames(edited), "class");
  const weeks = ["2026-03-02", "2026-03-09", "2026-03-16"];
  const fridayMeetings = weeks.flatMap((monday) => buildWeekPreview(preview, monday).days[4].occurrences);
  expect(fridayMeetings.map(({ date }) => date)).toEqual(["2026-03-06", "2026-03-13", "2026-03-20"]);
  for (const meeting of fridayMeetings) {
    expect(meeting).toMatchObject({
      courseName: "Digital Cartography", room: "Demo Hall 202", startMinutes: 540, endMinutes: 600,
    });
  }
  expect(buildWeekPreview(preview, weeks[0]).days[2].occurrences).toMatchObject([
    { courseCode: "FIC 1101-B01", courseName: "Digital Cartography", room: "Demo Hall 101" },
  ]);

  const exportData = toExportData(edited, page.pageType);
  expect(exportData[0]).toMatchObject({ startDate: "03/04/2026", endDate: "03/20/2026" });
  const events = await captureCalendarExport(exportData, page.pageType, "uOttawa_Class_Schedule.ics");
  expect(events).toEqual([
    expect.arrayContaining([
      "SUMMARY:FIC 1101-A01 (Lecture)",
      "DESCRIPTION:Digital Cartography\\nInstructor: Alex Example",
      "LOCATION:Demo Hall 202",
      "DTSTART:20260306T090000",
      "DTEND:20260306T100000",
      "RRULE:FREQ=WEEKLY;UNTIL=20260320T235900;BYDAY=FR",
    ]),
    expect.arrayContaining([
      "SUMMARY:FIC 1101-B01 (Lab)",
      "DESCRIPTION:Digital Cartography\\nInstructor: Alex Example",
      "LOCATION:Demo Hall 101",
      "DTSTART:20260304T090000",
      "RRULE:FREQ=WEEKLY;UNTIL=20260320T235900;BYDAY=WE",
    ]),
  ]);
});
