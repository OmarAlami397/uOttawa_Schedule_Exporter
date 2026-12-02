import { useEffect, useReducer, useRef, useState } from "react";
import { parseClassTable } from "./parsers/class-parser.js";
import { parseExamTable } from "./parsers/exam-parser.js";
import { exportToIcs } from "./services/ics-export.js";
import { findSchedulePage } from "./services/schedule-page.js";
import { clearDraft, loadDraft, saveDraft } from "./services/draft-storage.js";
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
  const [restored, setRestored] = useState(false);
  const saveTimer = useRef(null);
  const lastSaved = useRef(null);
  const phase = readPhase ?? extension.phase;

  // Restore a saved draft so closing and reopening the popup keeps the review.
  useEffect(() => {
    let cancelled = false;
    loadDraft()
      .then((saved) => {
        if (cancelled || !saved) return;
        lastSaved.current = { review: saved.review, view: saved.view };
        dispatch({ type: "reset", review: saved.review });
        setReviewPageType(saved.pageType);
        setDraftInfo({ pageType: saved.pageType, savedAt: saved.savedAt });
        setRestored(true);
        setView(saved.view);
      })
      .catch((error) => console.error("Draft loading error:", error));
    return () => { cancelled = true; };
  }, []);

  // Autosave after edits settle. Only a parsed or restored review becomes a draft.
  useEffect(() => {
    if (!reviewPageType) return;
    const timeout = setTimeout(() => {
      const unchanged = lastSaved.current?.review === review && lastSaved.current?.view === view;
      if (unchanged) return;
      const sameReview = lastSaved.current?.review === review && draftInfo?.savedAt;
      const savedAt = sameReview ? draftInfo.savedAt : Date.now();
      saveDraft({ pageType: reviewPageType, view, savedAt, review })
        .then(() => {
          if (!extension.mounted.current) return;
          lastSaved.current = { review, view };
          setDraftInfo({ pageType: reviewPageType, savedAt });
        })
        .catch((error) => console.error("Draft saving error:", error));
    }, 300);
    saveTimer.current = timeout;
    return () => clearTimeout(timeout);
  }, [review, view, reviewPageType, draftInfo]);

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
      setRestored(false);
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
  }

  function cancelExport() {
    dispatch({ type: "dismiss-removal" });
    setView("main");
    setExportResult(null);
    extension.setStatus("");
  }

  async function discardDraft() {
    // Clear the pending autosave before storage removal so a queued write cannot resurrect the draft.
    clearTimeout(saveTimer.current);
    lastSaved.current = null;
    try {
      await clearDraft();
      if (!extension.mounted.current) return;
      dispatch({ type: "reset", review: emptyReview });
      setDraftInfo(null);
      setReviewPageType(null);
      setRestored(false);
      setView("main");
      extension.setStatus("Saved review discarded.");
    } catch (error) {
      console.error("Draft discard failed:", error);
      if (extension.mounted.current) extension.setStatus("Couldn't discard the saved review.");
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
      onDiscard={discardDraft}
      onResumeReview={() => setView("exporting")}
    />
  ) : (
    <ExportReview
      review={review}
      pageType={reviewPageType}
      dispatch={dispatch}
      savedAt={draftInfo?.savedAt}
      restored={restored}
      lastRemoval={lastRemoval}
      onUndoRemoval={() => dispatch({ type: "undo-remove" })}
      onConfirm={confirmExport}
      onCancel={cancelExport}
      onRefresh={refreshCourses}
    />
  );
}
