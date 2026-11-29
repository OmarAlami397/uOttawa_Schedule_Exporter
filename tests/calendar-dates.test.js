import { expect, test } from "vitest";
import { addDays, buildWeekPreview, calendarDate, preparePreview } from "../src/services/schedule-preview.js";
import { CLASS_PAGE, createReview, eventsWithCourseNames } from "../src/state/review-state.js";
import { classRow } from "./helpers/schedule-fixtures.js";

test.each([
  { season: "spring", saturday: "2026-03-07", sunday: "2026-03-08", offsetBefore: 300, offsetAfter: 240 },
  { season: "fall", saturday: "2026-10-31", sunday: "2026-11-01", offsetBefore: 240, offsetAfter: 300 },
])("moves by one calendar day across the $season daylight-saving transition", ({
  saturday, sunday, offsetBefore, offsetAfter,
}) => {
  expect(calendarDate(saturday).getTimezoneOffset()).toBe(offsetBefore);
  expect(calendarDate(sunday).getTimezoneOffset()).toBe(offsetAfter);
  expect(addDays(saturday, 1)).toBe(sunday);
  expect(addDays(sunday, -1)).toBe(saturday);
});

test("keeps Friday meetings at the same time after the fall clock change", () => {
  const review = createReview([classRow({ startDate: "10/30/2026", endDate: "11/07/2026" })], CLASS_PAGE);
  const preview = preparePreview(eventsWithCourseNames(review), "class");
  const weeks = ["2026-10-26", "2026-11-02", "2026-11-09"];
  const meetings = weeks.flatMap((week) => buildWeekPreview(preview, week).days[4].occurrences);
  expect(meetings).toMatchObject([
    { date: "2026-10-30", startMinutes: 540, endMinutes: 600 },
    { date: "2026-11-06", startMinutes: 540, endMinutes: 600 },
  ]);
  expect(preview.bounds.lastDate).toBe("2026-11-06");
});

test("includes a one-day class scheduled on leap day", () => {
  const review = createReview([
    classRow({ componentDay: "Tuesday", startDate: "02/29/2028", endDate: "02/29/2028" }),
  ], CLASS_PAGE);
  const preview = preparePreview(eventsWithCourseNames(review), "class");
  expect(preview.issues).toEqual([]);
  const meetings = buildWeekPreview(preview, "2028-02-28").days.flatMap(({ occurrences }) => occurrences);
  expect(meetings.map(({ date }) => date)).toEqual(["2028-02-29"]);
});
