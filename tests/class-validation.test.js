import { expect, test } from "vitest";
import { buildWeekPreview, preparePreview } from "../src/services/schedule-preview.js";
import { CLASS_PAGE, createReview, eventsWithCourseNames, validateReview } from "../src/state/review-state.js";
import { classRow } from "./helpers/schedule-fixtures.js";

test.each([
  { label: "an unknown weekday", fields: { componentDay: "TBA" }, field: "componentDay", message: "Choose a day." },
  { label: "an impossible start date", fields: { startDate: "2026-02-29" }, field: "startDate", message: "Enter a valid date." },
  { label: "a reversed date range", fields: { endDate: "2026-03-03" }, field: "endDate", message: "End date must be on or after the start date." },
  { label: "a date range without the meeting weekday", fields: { endDate: "2026-03-05" }, field: "endDate", message: "This date range does not include the selected weekday." },
  { label: "24:00 as a start time", fields: { startTime: "24:00" }, field: "startTime", message: "Enter a valid time." },
  { label: "10:60 as an end time", fields: { endTime: "10:60" }, field: "endTime", message: "Enter a valid time." },
  { label: "equal start and end times", fields: { endTime: "09:00" }, field: "endTime", message: "End time must be after the start time." },
  { label: "an end time before the start time", fields: { endTime: "08:59" }, field: "endTime", message: "End time must be after the start time." },
])("rejects $label in a class meeting", ({ fields, field, message }) => {
  const initial = createReview([classRow()], CLASS_PAGE);
  const [event] = initial.events;
  const review = { ...initial, events: [{ ...event, ...fields }] };
  const issues = [{ id: event.id, field, message }];
  expect(validateReview(review, CLASS_PAGE)).toEqual(issues);

  const preview = preparePreview(eventsWithCourseNames(review), "class");
  expect(preview.issues).toEqual(issues);
  expect(preview.bounds).toBeNull();
  expect(buildWeekPreview(preview, "2026-03-02").days.flatMap(({ occurrences }) => occurrences)).toEqual([]);
});
