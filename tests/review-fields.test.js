import { expect, test } from "vitest";
import { componentLabel, eventSummary } from "../src/services/event-summary.js";
import {
  CLASS_PAGE,
  EXAM_PAGE,
  createReview,
  reviewReducer,
  toExportData,
  validateReview,
} from "../src/state/review-state.js";
import { classRow, examRow } from "./helpers/schedule-fixtures.js";

test("normalizes a leap-day exam and exports the edited date", () => {
  const review = createReview([examRow({ examDate: "2/29/2028" })], EXAM_PAGE);
  const [exam] = review.events;
  expect(exam.examDate).toBe("2028-02-29");
  expect(validateReview(review, EXAM_PAGE)).toEqual([]);

  const edited = reviewReducer(review, {
    type: "edit", id: exam.id, field: "examDate", value: "2028-03-01",
  });
  expect(toExportData(edited, EXAM_PAGE)[0].examDate).toBe("03/01/2028");
});

test.each([
  ["12 AM – 12 PM", "00:00", "12:00"],
  ["9AM – 12PM", "09:00", "12:00"],
  ["1:05 pm - 23:59", "13:05", "23:59"],
])("normalizes the exam schedule %s", (schedule, startTime, endTime) => {
  const review = createReview([examRow({ schedule })], EXAM_PAGE);
  expect(review.events[0]).toMatchObject({ startTime, endTime });
  expect(validateReview(review, EXAM_PAGE)).toEqual([]);
  expect(toExportData(review, EXAM_PAGE)[0].schedule).toBe(`${startTime} - ${endTime}`);
});

test.each([
  { label: "February 29 in 2027", source: { examDate: "02/29/2027" }, field: "examDate" },
  { label: "February 30 in 2028", source: { examDate: "02/30/2028" }, field: "examDate" },
  { label: "13AM", source: { schedule: "13AM - 2PM" }, field: "startTime" },
  { label: "09:60", source: { schedule: "9AM - 09:60" }, field: "endTime" },
])("flags $label in the exam review", ({ source, field }) => {
  const review = createReview([examRow(source)], EXAM_PAGE);
  const [event] = review.events;
  expect(event[field]).toBe("");
  expect(validateReview(review, EXAM_PAGE)).toEqual([
    expect.objectContaining({ id: event.id, field }),
  ]);
});

test("shows the lecture label, weekday, local times, and room", () => {
  const [event] = createReview([classRow({ component: "LEC" })], CLASS_PAGE).events;
  expect(componentLabel(event, true)).toBe("Lecture");
  expect(eventSummary(event, true)).toBe("Friday · 9:00 AM–10:00 AM · Demo Hall 101");
});

test("keeps an unfamiliar component label and shows missing details", () => {
  const project = classRow({ component: "Project", componentDay: "N/A", componentTime: "N/A", room: "" });
  const [event] = createReview([project], CLASS_PAGE).events;
  expect(componentLabel(event, true)).toBe("Project");
  expect(eventSummary(event, true)).toBe("Day needed · Time needs attention · Room not provided");
});
