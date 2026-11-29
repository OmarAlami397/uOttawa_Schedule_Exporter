import { expect, test } from "vitest";
import { buildWeekPreview, preparePreview } from "../src/services/schedule-preview.js";
import { createReviewSession, reviewSessionReducer } from "../src/state/review-session.js";
import {
  CLASS_PAGE,
  createReview,
  eventsWithCourseNames,
  toExportData,
  validateReview,
} from "../src/state/review-state.js";
import { classRow } from "./helpers/schedule-fixtures.js";

test("removes one meeting or a whole course and lets the user undo the removal", () => {
  const initial = createReviewSession(createReview([
    classRow(),
    classRow({ courseCode: "FIC 1202-A01", courseName: "Applied Design" }),
    classRow({ courseCode: "FIC 1101-B01", component: "Lab", componentDay: "Wednesday" }),
  ], CLASS_PAGE));
  const [lecture, design, lab] = initial.review.events;

  const withoutLab = reviewSessionReducer(initial, { type: "remove", ids: [lab.id] });
  expect(withoutLab.review.courses.map(({ code }) => code)).toEqual(["FIC 1101", "FIC 1202"]);
  expect(toExportData(withoutLab.review, CLASS_PAGE).map(({ courseCode }) => courseCode))
    .toEqual(["FIC 1101-A01", "FIC 1202-A01"]);

  const restoredLab = reviewSessionReducer(withoutLab, { type: "undo-remove" });
  expect(restoredLab.review.events.map(({ id }) => id)).toEqual([lecture.id, design.id, lab.id]);

  const withoutCourse = reviewSessionReducer(restoredLab, { type: "remove", ids: [lecture.id, lab.id] });
  expect(withoutCourse.review.courses.map(({ code }) => code)).toEqual(["FIC 1202"]);
  const edited = reviewSessionReducer(withoutCourse, {
    type: "edit", id: design.id, field: "room", value: "Studio 2",
  });
  const restoredCourse = reviewSessionReducer(edited, { type: "undo-remove" });
  expect(restoredCourse.review.courses.map(({ code }) => code)).toEqual(["FIC 1101", "FIC 1202"]);
  expect(toExportData(restoredCourse.review, CLASS_PAGE)).toMatchObject([
    { courseCode: "FIC 1101-A01", room: "Demo Hall 101" },
    { courseCode: "FIC 1202-A01", room: "Studio 2" },
    { courseCode: "FIC 1101-B01", room: "Demo Hall 101" },
  ]);
});

test("replaces local edits and removals when a fresh schedule is loaded", () => {
  const lecture = classRow();
  const lab = classRow({ courseCode: "FIC 1101-B01", component: "Lab" });
  const initial = createReviewSession(createReview([lecture, lab], CLASS_PAGE));
  const edited = reviewSessionReducer(initial, {
    type: "edit", id: initial.review.events[0].id, field: "room", value: "Local room edit",
  });
  const removed = reviewSessionReducer(edited, { type: "remove", ids: [initial.review.events[1].id] });

  const newReview = createReview([{ ...lecture, room: "Updated Hall 204" }, lab], CLASS_PAGE);
  const refreshed = reviewSessionReducer(removed, { type: "reset", review: newReview });
  const afterUndo = reviewSessionReducer(refreshed, { type: "undo-remove" });
  expect(refreshed.lastRemoval).toBeNull();
  expect(toExportData(afterUndo.review, CLASS_PAGE)).toMatchObject([
    { courseCode: "FIC 1101-A01", room: "Updated Hall 204" },
    { courseCode: "FIC 1101-B01", room: "Demo Hall 101" },
  ]);
});

test("flags an incomplete meeting and includes it in preview once repaired", () => {
  const initial = createReviewSession(createReview([
    classRow(),
    classRow({ courseCode: "FIC 1202-A01", component: "Project", componentDay: "N/A", componentTime: "N/A" }),
  ], CLASS_PAGE));
  const [lecture, project] = initial.review.events;
  const issues = validateReview(initial.review, CLASS_PAGE);
  expect(issues.map(({ id, field }) => ({ id, field }))).toEqual([
    { id: project.id, field: "componentDay" },
    { id: project.id, field: "startTime" },
    { id: project.id, field: "endTime" },
  ]);
  const before = preparePreview(eventsWithCourseNames(initial.review), "class");
  const monday = "2026-03-02";
  const beforeWeek = buildWeekPreview(before, monday);
  expect(beforeWeek.days.flatMap(({ occurrences }) => occurrences.map(({ eventId }) => eventId)))
    .toEqual([lecture.id]);

  const corrected = Object.entries({ componentDay: "Thursday", startTime: "13:00", endTime: "14:00" })
    .reduce((session, [field, value]) => reviewSessionReducer(session, {
      type: "edit", id: project.id, field, value,
    }), initial);
  expect(validateReview(corrected.review, CLASS_PAGE)).toEqual([]);
  const after = preparePreview(eventsWithCourseNames(corrected.review), "class");
  expect(buildWeekPreview(after, monday).days[3].occurrences).toMatchObject([
    { eventId: project.id, date: "2026-03-05", startMinutes: 780, endMinutes: 840 },
  ]);
  expect(toExportData(corrected.review, CLASS_PAGE)[1]).toMatchObject({
    courseCode: "FIC 1202-A01", componentDay: "Thursday", componentTime: "13:00 - 14:00",
  });
});

test("applies a course rename only to its own sections", () => {
  const initial = createReviewSession(createReview([
    classRow(),
    classRow({ courseCode: "FIC 1101-B01", component: "Lab", componentDay: "Wednesday" }),
    classRow({ courseCode: "FIC 1202-A01", courseName: "Applied Design" }),
  ], CLASS_PAGE));
  const [course] = initial.review.courses;
  const edited = reviewSessionReducer(initial, {
    type: "edit-course", id: course.id, field: "courseName", value: "Digital Cartography",
  });

  const preview = preparePreview(eventsWithCourseNames(edited.review), "class");
  const occurrences = buildWeekPreview(preview, "2026-03-02").days.flatMap(({ occurrences }) => occurrences);
  const expectedNames = {
    "FIC 1101-A01": "Digital Cartography",
    "FIC 1101-B01": "Digital Cartography",
    "FIC 1202-A01": "Applied Design",
  };
  for (const records of [occurrences, toExportData(edited.review, CLASS_PAGE)]) {
    expect(Object.fromEntries(records.map(({ courseCode, courseName }) => [courseCode, courseName])))
      .toEqual(expectedNames);
  }
});

test("preserves the latest undo after a stale dismissal or unknown removal", () => {
  const initial = createReviewSession(createReview([
    classRow(),
    classRow({ courseCode: "FIC 1101-B01", component: "Lab" }),
    classRow({ courseCode: "FIC 1202-A01", courseName: "Applied Design" }),
  ], CLASS_PAGE));
  const [lecture, lab, design] = initial.review.events;
  const first = reviewSessionReducer(initial, { type: "remove", ids: [lecture.id] });
  const latest = reviewSessionReducer(first, { type: "remove", ids: [design.id] });

  const afterDismiss = reviewSessionReducer(latest, { type: "dismiss-removal", removal: first.lastRemoval });
  expect(afterDismiss).toEqual(latest);
  const afterUnknown = reviewSessionReducer(afterDismiss, { type: "remove", ids: ["missing-event"] });
  expect(afterUnknown).toEqual(latest);
  const restored = reviewSessionReducer(afterUnknown, { type: "undo-remove" });
  expect(restored.review.events).toEqual([lab, design]);
  expect(reviewSessionReducer(restored, { type: "undo-remove" })).toEqual(restored);
});

test("clears undo when the current removal notice is dismissed", () => {
  const initial = createReviewSession(createReview([classRow()], CLASS_PAGE));
  const [event] = initial.review.events;
  const removed = reviewSessionReducer(initial, { type: "remove", ids: [event.id] });
  const dismissed = reviewSessionReducer(removed, { type: "dismiss-removal", removal: removed.lastRemoval });

  expect(dismissed.lastRemoval).toBeNull();
  expect(reviewSessionReducer(dismissed, { type: "undo-remove" }).review).toEqual({ courses: [], events: [] });
});

test("expands and collapses all courses and meetings without changing export records", () => {
  const initial = createReviewSession(createReview([
    classRow(),
    classRow({ courseCode: "FIC 1101-B01", component: "Lab" }),
  ], CLASS_PAGE));
  const expanded = reviewSessionReducer(initial, { type: "expand-all", expanded: true });

  expect(expanded.review.courses.map(({ expanded }) => expanded)).toEqual([true]);
  expect(expanded.review.events.map(({ expanded }) => expanded)).toEqual([true, true]);
  expect(toExportData(expanded.review, CLASS_PAGE)).toEqual(toExportData(initial.review, CLASS_PAGE));
  expect(reviewSessionReducer(expanded, { type: "expand-all", expanded: false })).toEqual(initial);
});
