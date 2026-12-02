import { CLASS_PAGE, EXAM_PAGE } from "../state/review-state.js";

const DRAFT_KEY = "draftReview";

export function isValidDraft(draft) {
  if (!draft || typeof draft !== "object") return false;
  if (![CLASS_PAGE, EXAM_PAGE].includes(draft.pageType)) return false;
  if (draft.view !== "main" && draft.view !== "exporting") return false;
  if (typeof draft.savedAt !== "number") return false;
  if (!Array.isArray(draft.review?.courses) || !Array.isArray(draft.review?.events)) return false;
  return draft.review.events.every((event) => typeof event?.id === "string");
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
