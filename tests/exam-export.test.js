import { expect, test } from "vitest";
import { parseExamTable } from "../src/parsers/exam-parser.js";
import { findSchedulePage } from "../src/services/schedule-page.js";
import { buildWeekPreview, preparePreview } from "../src/services/schedule-preview.js";
import {
  EXAM_PAGE,
  createReview,
  eventsWithCourseNames,
  reviewReducer,
  toExportData,
  validateReview,
} from "../src/state/review-state.js";
import { captureCalendarExport, mockScheduleTab } from "./helpers/extension-boundaries.js";
import { examRow } from "./helpers/schedule-fixtures.js";

test("reads exams, edits the selected exam, and exports each exam once", async () => {
  mockScheduleTab("My Exam Schedule", [
    examRow({ examType: "Practical" }),
    examRow({ examType: "Written", examDate: "12/16/2030", room: "Sample Room 105" }),
  ]);
  const page = await findSchedulePage();
  expect(page).toEqual({ tabId: 42, pageType: EXAM_PAGE });
  const review = createReview(await parseExamTable(), page.pageType);
  expect(review.courses).toMatchObject([{ code: "FIC 1101", courseName: "Maps and Measurements" }]);

  const preview = preparePreview(eventsWithCourseNames(review), "exam");
  const [selected] = buildWeekPreview(preview, "2030-12-16").days[0].occurrences;
  expect(selected).toMatchObject({ label: "Written", room: "Sample Room 105" });
  const edited = reviewReducer(review, {
    type: "edit", id: selected.eventId, field: "room", value: "Revised Room 204",
  });
  expect(validateReview(edited, page.pageType)).toEqual([]);
  const updated = preparePreview(eventsWithCourseNames(edited), "exam");
  expect(buildWeekPreview(updated, "2030-12-16").days[0].occurrences).toMatchObject([
    { eventId: selected.eventId, room: "Revised Room 204" },
  ]);

  const events = await captureCalendarExport(
    toExportData(edited, page.pageType), page.pageType, "uOttawa_Exam_Schedule.ics",
  );
  expect(events).toEqual([
    expect.arrayContaining([
      "SUMMARY:Exam: FIC 1101-A00",
      "DESCRIPTION:Maps and Measurements\\nType: Practical",
      "LOCATION:Demo Hall 101",
      "DTSTART:20301209T090000",
      "DTEND:20301209T120000",
    ]),
    expect.arrayContaining([
      "SUMMARY:Exam: FIC 1101-A00",
      "DESCRIPTION:Maps and Measurements\\nType: Written",
      "LOCATION:Revised Room 204",
      "DTSTART:20301216T090000",
      "DTEND:20301216T120000",
    ]),
  ]);
  expect(events.flat().filter((line) => line.startsWith("RRULE:"))).toEqual([]);
});
