import { expect, test } from "vitest";
import {
  addDays,
  buildWeekPreview,
  clampPreviewWeek,
  initialPreviewWeek,
  preparePreview,
} from "../src/services/schedule-preview.js";
import {
  EXAM_PAGE,
  createReview,
  eventsWithCourseNames,
  validateReview,
} from "../src/state/review-state.js";
import { examRow } from "./helpers/schedule-fixtures.js";

test("navigates to the next exam week and stops at the schedule boundaries", () => {
  const review = createReview([
    examRow(),
    examRow({ courseCode: "FIC 1202-A00", examDate: "12/16/2030" }),
  ], EXAM_PAGE);
  const preview = preparePreview(eventsWithCourseNames(review), "exam");
  const first = initialPreviewWeek(preview.bounds, "2030-12-01");
  expect(first).toBe("2030-12-09");
  expect(buildWeekPreview(preview, first).days[0].occurrences).toMatchObject([
    { date: "2030-12-09", courseCode: "FIC 1101-A00" },
  ]);

  const next = clampPreviewWeek(addDays(first, 7), preview.bounds);
  expect(next).toBe("2030-12-16");
  expect(buildWeekPreview(preview, next).days[0].occurrences).toMatchObject([
    { date: "2030-12-16", courseCode: "FIC 1202-A00" },
  ]);
  expect(clampPreviewWeek(addDays(next, 7), preview.bounds)).toBe(next);
  expect(clampPreviewWeek(addDays(next, -7), preview.bounds)).toBe(first);
  expect(clampPreviewWeek(addDays(first, -7), preview.bounds)).toBe(first);
});

test("shows overlapping exams side by side and keeps them valid for export", () => {
  const review = createReview([
    examRow({ schedule: "10:30AM - 12:30PM" }),
    examRow({ courseCode: "FIC 1202-A00", schedule: "12:00PM - 2:00PM" }),
    examRow({ courseCode: "FIC 1303-A00", schedule: "2:00PM - 3:00PM" }),
  ], EXAM_PAGE);
  const preview = preparePreview(eventsWithCourseNames(review), "exam");
  const week = buildWeekPreview(preview, "2030-12-09");
  expect(week.conflictCount).toBe(2);
  expect(week.days[0].occurrences).toMatchObject([
    { courseCode: "FIC 1101-A00", lane: 0, laneCount: 2, conflict: true },
    { courseCode: "FIC 1202-A00", lane: 1, laneCount: 2, conflict: true },
    { courseCode: "FIC 1303-A00", lane: 0, laneCount: 1, conflict: false },
  ]);
  expect(validateReview(review, EXAM_PAGE)).toEqual([]);
});

test("opens the current week inside the schedule and the first week outside it", () => {
  const review = createReview([
    examRow({ examDate: "12/02/2030" }),
    examRow({ examDate: "12/16/2030" }),
  ], EXAM_PAGE);
  const { bounds } = preparePreview(eventsWithCourseNames(review), "exam");
  expect(initialPreviewWeek(bounds, "2030-11-30")).toBe("2030-12-02");
  expect(initialPreviewWeek(bounds, "2030-12-15")).toBe("2030-12-09");
  expect(initialPreviewWeek(bounds, "2030-12-23")).toBe("2030-12-02");
});

test("keeps the Saturday column in an empty week between exams", () => {
  const review = createReview([
    examRow({ examDate: "12/07/2030" }),
    examRow({ examDate: "12/16/2030" }),
  ], EXAM_PAGE);
  const preview = preparePreview(eventsWithCourseNames(review), "exam");
  const first = buildWeekPreview(preview, "2030-12-02");
  const gap = buildWeekPreview(preview, "2030-12-09");
  const last = buildWeekPreview(preview, "2030-12-16");

  expect(first.days[5].occurrences).toMatchObject([{ date: "2030-12-07" }]);
  expect(gap.days.map(({ date }) => date)).toEqual([
    "2030-12-09", "2030-12-10", "2030-12-11", "2030-12-12", "2030-12-13", "2030-12-14",
  ]);
  expect(gap.days.flatMap(({ occurrences }) => occurrences)).toEqual([]);
  expect(last.days[0].occurrences).toMatchObject([{ date: "2030-12-16" }]);
});

test("reuses a column during chained overlaps and splits back-to-back groups", () => {
  const review = createReview([
    examRow({ courseCode: "FIC 1103-A00", schedule: "10:00AM - 11:00AM" }),
    examRow({ courseCode: "FIC 1104-A00", schedule: "11:00AM - 12:00PM" }),
    examRow({ courseCode: "FIC 1101-A00", schedule: "9:00AM - 10:00AM" }),
    examRow({ courseCode: "FIC 1102-A00", schedule: "9:30AM - 10:30AM" }),
  ], EXAM_PAGE);
  const preview = preparePreview(eventsWithCourseNames(review), "exam");
  const week = buildWeekPreview(preview, "2030-12-09");

  expect(week.conflictCount).toBe(3);
  expect(week.days[0].occurrences).toMatchObject([
    { courseCode: "FIC 1101-A00", lane: 0, laneCount: 2, conflict: true },
    { courseCode: "FIC 1102-A00", lane: 1, laneCount: 2, conflict: true },
    { courseCode: "FIC 1103-A00", lane: 0, laneCount: 2, conflict: true },
    { courseCode: "FIC 1104-A00", lane: 0, laneCount: 1, conflict: false },
  ]);
});

test("gives simultaneous exams distinct columns and counts conflicts across days", () => {
  const review = createReview([
    examRow(),
    examRow({ courseCode: "FIC 1102-A00" }),
    examRow({ courseCode: "FIC 1103-A00" }),
    examRow({ courseCode: "FIC 1104-A00", examDate: "12/10/2030" }),
    examRow({ courseCode: "FIC 1105-A00", examDate: "12/10/2030" }),
  ], EXAM_PAGE);
  const preview = preparePreview(eventsWithCourseNames(review), "exam");
  const week = buildWeekPreview(preview, "2030-12-09");

  expect(week.conflictCount).toBe(5);
  expect(week.days[0].occurrences).toMatchObject([
    { lane: 0, laneCount: 3, conflict: true },
    { lane: 1, laneCount: 3, conflict: true },
    { lane: 2, laneCount: 3, conflict: true },
  ]);
  expect(week.days[1].occurrences).toMatchObject([
    { lane: 0, laneCount: 2, conflict: true },
    { lane: 1, laneCount: 2, conflict: true },
  ]);
});
