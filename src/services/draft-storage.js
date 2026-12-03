import { CLASS_PAGE, EXAM_PAGE, isValidReviewRecords } from "../state/review-state.js";

const DRAFT_KEY = "draftReview";

export function isValidDraft(draft) {
  if (!draft || typeof draft !== "object") return false;
  if (![CLASS_PAGE, EXAM_PAGE].includes(draft.pageType)) return false;
  if (draft.view !== "main" && draft.view !== "exporting") return false;
  if (!Number.isFinite(draft.savedAt)) return false;
  return isValidReviewRecords(draft.review);
}

export function planDraft(lastSaved, pageType, view, review) {
  const sameReview = lastSaved?.review === review;
  // Unchanged content saves nothing; a view-only change keeps the original timestamp.
  if (sameReview && lastSaved?.view === view) return null;
  return { pageType, view, savedAt: sameReview ? lastSaved.savedAt ?? Date.now() : Date.now(), review };
}

export function savedAtLabel(savedAt) {
  const date = new Date(savedAt);
  const day = date.toLocaleDateString("en-CA", { month: "short", day: "numeric" });
  const time = date.toLocaleTimeString("en-CA", { hour: "numeric", minute: "2-digit", hourCycle: "h23" });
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
