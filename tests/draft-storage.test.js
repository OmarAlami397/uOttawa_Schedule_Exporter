import { afterEach, expect, test, vi } from "vitest";
import { clearDraft, isValidDraft, loadDraft, planDraft, savedAtLabel, saveDraft } from "../src/services/draft-storage.js";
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

function baseDraft(overrides = {}) {
  return { pageType: CLASS_PAGE, view: "exporting", savedAt: 1, review: { courses: [], events: [] }, ...overrides };
}

function linkedDraft(eventPatch = {}, coursePatch = {}, view = "exporting") {
  return {
    pageType: CLASS_PAGE, view, savedAt: 1,
    review: {
      courses: [{ id: "course-0", code: "FIC 1101", courseName: "Intro", ...coursePatch }],
      events: [{ id: "event-0", courseId: "course-0", courseCode: "FIC 1101-A01", component: "Lecture", examType: "", room: "Room A", ...eventPatch }],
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
    baseDraft({ pageType: "My Weird Page" }),
    baseDraft({ view: "settings" }),
    baseDraft({ savedAt: "yesterday" }),
    baseDraft({ savedAt: NaN }),
    { ...baseDraft(), review: { courses: [] } },
    baseDraft({ review: { courses: [], events: [{ room: "no id" }] } }),
    baseDraft({ review: { courses: [null], events: [] } }),
    linkedDraft({ courseId: "course-9" }),
    linkedDraft({ courseCode: 123 }),
    linkedDraft({ component: {} }),
    linkedDraft({ room: {} }),
    linkedDraft({}, { courseName: {} }),
  ];

  for (const payload of cases) {
    mockDraftStorage({ draftReview: payload });
    expect(await loadDraft()).toBeNull();
  }

  expect(isValidDraft(linkedDraft({}, {}, "main"))).toBe(true);
});

test("planDraft skips unchanged content, preserves timestamps on view flips, and stamps fresh edits", () => {
  const review = { courses: [], events: [] };
  const lastSaved = { review, view: "main", savedAt: 5 };
  expect(planDraft(lastSaved, CLASS_PAGE, "main", review)).toBeNull();
  expect(planDraft(lastSaved, CLASS_PAGE, "exporting", review)).toMatchObject({ view: "exporting", savedAt: 5 });
  const fresh = { courses: [{ id: "course-0", code: "FIC 1101", courseName: "Intro" }], events: [] };
  expect(planDraft(lastSaved, CLASS_PAGE, "main", fresh).savedAt).toBeGreaterThan(5);
});

test("savedAtLabel matches the popup's en-CA date style", () => {
  expect(savedAtLabel(new Date(2025, 6, 4, 14, 5).getTime())).toBe("Jul 4 at 14:05");
});

test("discard clears the stored draft", async () => {
  const data = mockDraftStorage();
  await saveDraft(linkedDraft());
  await clearDraft();
  expect(await loadDraft()).toBeNull();
  expect(data.draftReview).toBeUndefined();
});
