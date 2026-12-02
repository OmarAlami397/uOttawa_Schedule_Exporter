import { CLASS_PAGE, EXAM_PAGE } from "../state/review-state.js";

const DRAFT_KEY = "draftReview";

export function isValidDraft(draft) {
  if (!draft || typeof draft !== "object") return false;
  if (![CLASS_PAGE, EXAM_PAGE].includes(draft.pageType)) return false;
  if (draft.view !== "main" && draft.view !== "exporting") return false;
  if (!Number.isFinite(draft.savedAt)) return false;
  const courses = draft.review?.courses;
  const events = draft.review?.events;
  if (!Array.isArray(courses) || !Array.isArray(events)) return false;
  if (!courses.every((course) => typeof course?.id === "string" && typeof course?.code === "string"
    && typeof course?.courseName === "string")) return false;
  const courseIds = new Set(courses.map((course) => course.id));
  // Values rendered directly must stay strings so a damaged draft cannot crash the popup.
  return events.every((event) => typeof event?.id === "string" && courseIds.has(event.courseId)
    && typeof event?.courseCode === "string" && typeof event?.component === "string" && typeof event?.examType === "string");
}

export function savedAtLabel(savedAt) {
  const date = new Date(savedAt);
  const day = date.toLocaleDateString([], { month: "short", day: "numeric" });
  const time = date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  return `${day} at ${time}`;
}

export async function loadDraft() {
  const draft = (await chrome.storage.local.get(DRAFT_KEY))[DRAFT_KEY];
  return isValidDraft(draft) ? draft : null;
}

export async function saveDraft(draft) {
  await chrome.storage.local.set({ [DRAFT_KEY]: draft });
}

export async function clearDraft() {
  await chrome.storage.local.remove(DRAFT_KEY);
}
