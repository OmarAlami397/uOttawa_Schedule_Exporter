import { afterEach, expect, test, vi } from "vitest";
import { clearDraft, isValidDraft, loadDraft, saveDraft } from "../src/services/draft-storage.js";
import { CLASS_PAGE, createReview, emptyReview, toExportData } from "../src/state/review-state.js";
import { createReviewSession, reviewSessionReducer } from "../src/state/review-session.js";
import { classRow } from "./helpers/schedule-fixtures.js";

function mockDraftStorage(initial = {}) {
  const data = { ...initial };
  vi.stubGlobal("chrome", {
    storage: {
      local: {
        get: async (key) => ({ [key]: data[key] }),
        set: async (object) => Object.assign(data, object),
        remove: async (key) => delete data[key],
      },
    },
  });
  return data;
}

function linkedDraft(eventPatch = {}, coursePatch = {}) {
  return {
    pageType: CLASS_PAGE, view: "exporting", savedAt: 1,
    review: {
      courses: [{ id: "course-0", code: "FIC 1101", courseName: "Intro", ...coursePatch }],
      events: [{ id: "event-0", courseId: "course-0", courseCode: "FIC 1101-A01", component: "Lecture", examType: "", ...eventPatch }],
    },
  };
}

afterEach(() => vi.unstubAllGlobals());

test("reopening the popup restores edits, removals and expansion state from the saved draft", async () => {
  mockDraftStorage();
  const session = createReviewSession(createReview([classRow(), classRow({ component: "Lab" })], CLASS_PAGE));
  const edited = reviewSessionReducer(session, {
    type: "edit", id: session.review.events[0].id, field: "room", value: "Saved room",
  });
  const removed = reviewSessionReducer(edited, { type: "remove", ids: [session.review.events[1].id] });
  const expanded = reviewSessionReducer(removed, { type: "toggle-course", id: removed.review.courses[0].id });
  const draft = { pageType: CLASS_PAGE, view: "exporting", savedAt: 1_700_000_000_000, review: expanded.review };

  await saveDraft(draft);
  const loaded = await loadDraft();
  expect(loaded).toEqual(draft);

  const reopened = reviewSessionReducer(createReviewSession(emptyReview), { type: "reset", review: loaded.review });
  expect(toExportData(reopened.review, CLASS_PAGE)).toMatchObject([{ courseCode: "FIC 1101-A01", room: "Saved room" }]);
  expect(reopened.review.events.map(({ id }) => id)).toEqual([session.review.events[0].id]);
  expect(reopened.review.courses[0].expanded).toBe(true);
});

test("corrupted drafts load as null instead of crashing the popup", async () => {
  const cases = [
    null,
    "not a draft",
    { pageType: "My Weird Page", view: "exporting", savedAt: 1, review: { courses: [], events: [] } },
    { pageType: CLASS_PAGE, view: "settings", savedAt: 1, review: { courses: [], events: [] } },
    { pageType: CLASS_PAGE, view: "exporting", savedAt: "yesterday", review: { courses: [], events: [] } },
    { pageType: CLASS_PAGE, view: "exporting", savedAt: NaN, review: { courses: [], events: [] } },
    { pageType: CLASS_PAGE, view: "exporting", savedAt: 1, review: { courses: [] } },
    { pageType: CLASS_PAGE, view: "exporting", savedAt: 1, review: { courses: [], events: [{ room: "no id" }] } },
    { pageType: CLASS_PAGE, view: "exporting", savedAt: 1, review: { courses: [null], events: [] } },
    linkedDraft({ courseId: "course-9" }),
    linkedDraft({ courseCode: 123 }),
    linkedDraft({ component: {} }),
    linkedDraft({}, { courseName: {} }),
  ];

  for (const payload of cases) {
    mockDraftStorage({ draftReview: payload });
    expect(await loadDraft()).toBeNull();
  }

  expect(isValidDraft({
    pageType: CLASS_PAGE, view: "main", savedAt: 1,
    review: {
      courses: [{ id: "course-0", code: "FIC 1101", courseName: "Intro" }],
      events: [{ id: "event-0", courseId: "course-0", courseCode: "FIC 1101-A01", component: "Lecture", examType: "" }],
    },
  })).toBe(true);
});

test("discard clears the stored draft", async () => {
  const data = mockDraftStorage();
  await saveDraft({
    pageType: CLASS_PAGE, view: "main", savedAt: 2,
    review: { courses: [{ id: "course-0", code: "FIC 1101" }], events: [{ id: "event-0", courseId: "course-0" }] },
  });

  await clearDraft();
  expect(await loadDraft()).toBeNull();
  expect(data.draftReview).toBeUndefined();
});
