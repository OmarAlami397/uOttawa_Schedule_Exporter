import { useEffect, useReducer, useRef, useState } from "react";
import { parseClassTable } from "./parsers/class-parser.js";
import { parseExamTable } from "./parsers/exam-parser.js";
import { exportToIcs } from "./services/ics-export.js";
import { findSchedulePage } from "./services/schedule-page.js";
import { clearDraft, loadDraft, planDraft, savedAtLabel, saveDraft } from "./services/draft-storage.js";
import ExportReview from "./components/ExportReview.jsx";
import MainView from "./components/MainView.jsx";
import {
  CLASS_PAGE,
  createReview,
  emptyReview,
  toExportData,
} from "./state/review-state.js";
import { createReviewSession, reviewSessionReducer } from "./state/review-session.js";
import { useExtension } from "./hooks/useExtension.js";

export default function App() {
  const extension = useExtension();
  const [{ review, lastRemoval }, dispatch] = useReducer(reviewSessionReducer, emptyReview, createReviewSession);
  const [view, setView] = useState("main");
  const [readPhase, setReadPhase] = useState(null);
  const [exportResult, setExportResult] = useState(null);
  const [reviewPageType, setReviewPageType] = useState(null);
  const [draftInfo, setDraftInfo] = useState(null);
  const [savedLabel, setSavedLabel] = useState(null);
  const [restored, setRestored] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [discarding, setDiscarding] = useState(false);
  const saveTimer = useRef(null);
  const lastSaved = useRef(null);
  const pendingDraft = useRef(null);
  const ownsReview = useRef(false);
  const phase = readPhase ?? extension.phase;

  // Restore a saved draft so closing and reopening the popup keeps the review.
  useEffect(() => {
    let cancelled = false;
    loadDraft()
      .then((saved) => {
        if (cancelled || !saved || ownsReview.current) return;
        ownsReview.current = true;
        lastSaved.current = { review: saved.review, view: saved.view, savedAt: saved.savedAt };
        dispatch({ type: "reset", review: saved.review });
        setReviewPageType(saved.pageType);
        const label = savedAtLabel(saved.savedAt);
        setDraftInfo({ label });
        setSavedLabel(label);
        setRestored(true);
        setView(saved.view);
      })
      .catch((error) => {
        console.error("Draft loading error:", error);
        if (!cancelled) extension.setStatus("Couldn't load your saved review.");
      });
    return () => { cancelled = true; };
  }, []);

  // Autosave after edits settle. Only a parsed or restored review becomes a draft.
  useEffect(() => {
    if (!reviewPageType) return;
    const draft = planDraft(lastSaved.current, reviewPageType, view, review);
    if (!draft) {
      // The cleared timer may have queued a draft from the abandoned change, so drop it.
      pendingDraft.current = null;
      return;
    }
    pendingDraft.current = draft;
    const timeout = setTimeout(() => {
      pendingDraft.current = null;
      saveDraft(draft)
        .then(() => {
          if (!extension.mounted.current || !ownsReview.current) return;
          lastSaved.current = { review, view, savedAt: draft.savedAt };
          const label = savedAtLabel(draft.savedAt);
          setDraftInfo({ label });
          setSavedLabel(label);
          setSaveError("");
        })
        .catch((error) => {
          console.error("Draft saving error:", error);
          if (extension.mounted.current && ownsReview.current) {
            setSavedLabel(null);
            setSaveError("Couldn't save your review. Closing the popup may lose your edits.");
          }
        });
    }, 300);
    saveTimer.current = timeout;
    return () => clearTimeout(timeout);
  }, [review, view, reviewPageType]);

  // Persist pending edits when the popup closes inside the debounce window.
  // Closing unloads the popup without React cleanup, so pagehide is the hook.
  useEffect(() => {
    const flush = () => {
      const pending = pendingDraft.current;
      pendingDraft.current = null;
      if (pending) saveDraft(pending).catch(() => {});
    };
    window.addEventListener("pagehide", flush);
    return () => window.removeEventListener("pagehide", flush);
  }, []);

  async function startExport() {
    if (extension.busy || readPhase === "reading" || !extension.pageType) return;

    setReadPhase("reading");
    setExportResult(null);
    extension.setStatus("");

    try {
      const data =
        extension.pageType === CLASS_PAGE ? await parseClassTable() : await parseExamTable();

      if (!extension.mounted.current) return;

      if (!data.length) {
        setReadPhase("empty");
        return;
      }

      dispatch({
        type: "reset",
        review: createReview(data, extension.pageType),
      });
      setReviewPageType(extension.pageType);
      setSavedLabel(null);
      setSaveError("");
      setRestored(false);
      ownsReview.current = true;
      setReadPhase(null);
      setView("exporting");
    } catch (error) {
      console.error("Parsing failed:", error);
      if (extension.mounted.current) setReadPhase("error");
    }
  }

  async function refreshCourses() {
    const page = await findSchedulePage();
    if (!page || page.pageType !== reviewPageType) {
      throw new Error(`Open ${reviewPageType} in uoZone, then refresh again.`);
    }

    const data = page.pageType === CLASS_PAGE
      ? await parseClassTable(page.tabId)
      : await parseExamTable(page.tabId);

    if (!extension.mounted.current) return;
    if (!data.length) {
      throw new Error("No events found. Check that the schedule has loaded, then refresh again.");
    }

    dispatch({ type: "reset", review: createReview(data, page.pageType) });
    setReviewPageType(page.pageType);
    setSavedLabel(null);
    setSaveError("");
    setRestored(false);
    setExportResult(null);
    extension.setStatus("");
  }

  function confirmExport() {
    const pageType = reviewPageType;
    const filename = pageType === CLASS_PAGE ? "uOttawa_Class_Schedule.ics" : "uOttawa_Exam_Schedule.ics";
    const eventCount = exportToIcs(toExportData(review, pageType), pageType, { filename });

    if (!eventCount) throw new Error("No valid events to export. Check the event dates and times.");

    setExportResult({ filename, eventCount, pageType });
    dispatch({ type: "dismiss-removal" });
    setView("main");
    setRestored(false);
  }

  function cancelExport() {
    dispatch({ type: "dismiss-removal" });
    setView("main");
    setExportResult(null);
    setRestored(false);
    extension.setStatus("");
  }

  async function discardDraft() {
    // Block draft actions during removal so a Resume or Start click cannot land inside the race,
    // and clear the pending autosave before storage removal so a queued write cannot resurrect the draft.
    setDiscarding(true);
    clearTimeout(saveTimer.current);
    lastSaved.current = null;
    pendingDraft.current = null;
    ownsReview.current = false;
    try {
      await clearDraft();
      if (!extension.mounted.current) return;
      dispatch({ type: "reset", review: emptyReview });
      setDraftInfo(null);
      setSavedLabel(null);
      setReviewPageType(null);
      setRestored(false);
      setSaveError("");
      setView("main");
      extension.setStatus("Saved review discarded.");
    } catch (error) {
      console.error("Draft discard failed:", error);
      // The draft survived the failed deletion, so the session keeps owning its review.
      ownsReview.current = true;
      if (extension.mounted.current) extension.setStatus("Couldn't discard the saved review.");
    } finally {
      if (extension.mounted.current) setDiscarding(false);
    }
  }

  return view === "main" ? (
    <MainView
      extension={extension}
      phase={phase}
      onStart={startExport}
      onRetry={readPhase ? startExport : extension.checkAgain}
      exportResult={exportResult}
      draft={draftInfo}
      draftPageType={reviewPageType}
      onDiscard={discardDraft}
      onResumeReview={() => setView("exporting")}
      saveError={saveError}
      discarding={discarding}
    />
  ) : (
    <ExportReview
      review={review}
      pageType={reviewPageType}
      dispatch={dispatch}
      savedLabel={savedLabel}
      restored={restored}
      saveError={saveError}
      lastRemoval={lastRemoval}
      onUndoRemoval={() => dispatch({ type: "undo-remove" })}
      onConfirm={confirmExport}
      onCancel={cancelExport}
      onRefresh={refreshCourses}
    />
  );
}
