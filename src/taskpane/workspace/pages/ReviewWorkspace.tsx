/**
 * The Review workspace (findings UX §4): one page with four lens tabs. The list
 * stays mounted while a sheet is open, so switching tab or opening a finding
 * never re-scans, unmounts a run controller or cancels a review.
 */
import React, { useCallback, useMemo, useRef, useState } from "react";
import { useSyncExternalStore } from "react";
import { Button, makeStyles, tokens } from "@fluentui/react-components";
import { LoadingState } from "../../components/common/LoadingState";
import { useShellAnnouncementOnChange } from "../../shell/announcementContext";
import { checkedFacts, coverageWarning, substanceReadNothing } from "../checkedFacts";
import { OutcomeLine } from "../components/DecisionFooter";
import LensTabs, { LENSES, type Lens } from "../components/LensTabs";
import ListSheet, { LIST_SHEET_TITLES, type ListSheetKind } from "../components/ListSheets";
import ListStrip, { listWarnings } from "../components/ListStrip";
import ReviewList, { quickFixOf } from "../components/ReviewList";
import RunBar from "../components/RunBar";
import StatusLine, { type StatusView } from "../components/StatusLine";
import { copyText } from "../copyText";
import { placeIn } from "../place";
import { profilePatchForGroup } from "../presenters/styleGroupItems";
import { buildStyleSummaryRows } from "../presenters/styleGroupSummary";
import { buildReviewLog } from "../reviewLog";
import { LOG_COPIED, LOG_NOT_COPIED, type ReportOutcome } from "../outcome";
import SheetContent from "../SheetContent";
import { isResolvedStatus, type EngineId, type ItemStatus } from "../statuses";
import { useWorkspaceStyleReview } from "../useDocumentOnlyReview";
import { useProfileAdoption } from "../useProfileAdoption";
import { useRelatedItems } from "../useRelatedItems";
import { useRunArea } from "../useRunArea";
import { useCloseOnLensChange, useSheetNavigation } from "../useSheetNavigation";
import { useWorkspaceQueues } from "../useWorkspaceQueues";
import type { AiRunRecord, ToneResult } from "../useWorkspaceShellState";
import { useWorkspaceStale } from "../useWorkspaceStale";
import { useLocalTone } from "../useLocalTone";
import { emptyMessage, IN_VIEW } from "../listView";
import { latest, openCountsOf, usePublishedSummary } from "../usePublishedSummary";
import { useTrackedEditingSwitch } from "../useTrackedEditingSwitch";
import { useArgumentLists } from "../useArgumentLists";
import { isMinor, orderItems } from "../words";
import type { ReviewWorkspaceProps } from "./ReviewWorkspaceProps";
export type { ReviewWorkspaceProps };
export type WorkspaceLens = Lens;

const useStyles = makeStyles({
  root: {
    display: "flex",
    flexDirection: "column",
    gap: tokens.spacingVerticalM,
  },
  list: { display: "flex", flexDirection: "column", gap: tokens.spacingVerticalS },
  links: { display: "flex", flexDirection: "column", alignItems: "flex-start" },
  note: {
    margin: 0,
    color: tokens.colorNeutralForeground2,
    fontSize: tokens.fontSizeBase200,
    overflowWrap: "anywhere",
  },
});

export default function ReviewWorkspace(props: ReviewWorkspaceProps): React.ReactNode {
  const { store, consistencyResult, hasProfile, onOpenProfile, onUpdateProfile } = props;
  const lens = props.lens ?? "all";
  const styles = useStyles();
  const snapshot = useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    store.getServerSnapshot,
  );

  const [ownTone, setOwnTone] = useState<ToneResult | null>(null);
  const toneResult = props.onToneResult === undefined ? ownTone : (props.toneResult ?? null);
  const onToneResult = props.onToneResult ?? setOwnTone;
  const [ownRun, setOwnRun] = useState<AiRunRecord | null>(null);
  const aiRun = props.aiRun === undefined ? ownRun : props.aiRun;

  const style = useWorkspaceStyleReview(hasProfile, props.styleScan);
  const area = useRunArea({
    lens,
    report: consistencyResult,
    onReport: props.onConsistencyResult,
    toneResult,
    onToneResult,
    aiRun,
    onRun: props.onAiRun ?? setOwnRun,
    onOpenSettings: props.onOpenSettings,
    style,
  });
  const stale = useWorkspaceStale({
    store,
    styleReport: style.report,
    retryStyle: () => void style.rescan(),
    refreshStyle: style.refresh,
    ...(props.readStructure === undefined ? {} : { readStructure: props.readStructure }),
    ...(props.contentSignal === undefined ? {} : { contentSignal: props.contentSignal }),
  });
  const place = useMemo(
    () => (stale.structure === null ? undefined : placeIn(stale.structure)),
    [stale.structure],
  );

  const localTone = useLocalTone(stale.structure);
  const items = useRelatedItems(snapshot.items, consistencyResult);
  const lensItems = useMemo(
    () => orderItems(items.filter((item) => lens === "all" || item.engine === lens)),
    [items, lens],
  );
  const statusOf = (key: string): ItemStatus => snapshot.statuses[key] ?? "open";

  const closeRef = useRef<() => void>(() => undefined);
  const navigation = useSheetNavigation({
    store,
    items: lensItems,
    onLeave: () => closeRef.current(),
  });
  /* A change to the document means the other reviews of it may be out of date. */
  const report = navigation.report;
  const { refresh } = style;
  const { check } = stale;
  const onOutcome = useCallback<ReportOutcome>(
    (outcome) => {
      report(outcome);
      if (outcome?.wrote !== true) return;
      void refresh();
      check();
    },
    [report, refresh, check],
  );

  const { adopt: adoptProfile, dialog: profileDialog } = useProfileAdoption({
    onUpdateProfile,
    rescan: style.rescan,
    store,
    onOutcome,
  });
  const queues = useWorkspaceQueues({
    store,
    style,
    place,
    toneResult,
    localTone,
    consistencyResult,
    recheckSubstanceWithAi: area.substance.recheck,
    adoptProfile,
    canUpdateProfile: onUpdateProfile !== undefined,
    onOutcome,
  });
  const argument = useArgumentLists(consistencyResult, store, snapshot.statuses, onOutcome);
  const { select, substance, tone, toneReplacement, writing } = queues;
  closeRef.current = queues.closePanels;

  const [choices, setChoices] = useState<Readonly<Record<string, string>>>({});
  const [view, setView] = useState<StatusView>("Open");

  /* Stable row callbacks, so a progress tick renders no row. */
  const actions = useRef({ select, items: lensItems });
  actions.current = { select, items: lensItems };
  const quickFix = useCallback((key: string): void => {
    const item = actions.current.items.find((entry) => entry.key === key);
    const label = item === undefined ? undefined : quickFixOf(item);
    const fix = item?.resolutions.find(
      (entry) => entry.oneClick === true && (entry.shortLabel ?? entry.label) === label,
    );
    if (fix !== undefined) actions.current.select(key, fix);
  }, []);
  const { open: openItem, undo } = navigation;
  const openRef = useRef(openItem);
  openRef.current = openItem;
  const open = useCallback((key: string) => openRef.current(key), []);

  const { trackedOn, trackedProblem, turnOnTracked, trackedOff } = useTrackedEditingSwitch();

  /* From a sheet, only that finding's engine may send text again. */
  function recheck(engine?: EngineId, edited?: boolean): void {
    stale.recheck();
    if (engine !== undefined && engine !== "tone") return;
    if ((edited === true || area.tone.stale) && toneResult !== null) area.tone.recheck(toneResult);
  }

  useCloseOnLensChange(lens, items, navigation);

  const openCounts = useMemo(
    () => openCountsOf(items, snapshot.statuses),
    [items, snapshot.statuses],
  );

  const resolved = lensItems.filter((item) => isResolvedStatus(statusOf(item.key))).length;
  const inView = lensItems.filter((item) => IN_VIEW[view](statusOf(item.key)));
  const minor = view === "Open" ? inView.filter(isMinor) : [];
  const listed = view === "Open" ? inView.filter((item) => !isMinor(item)) : inView;
  const styleRows = style.report === null ? [] : buildStyleSummaryRows(style.report);
  const explained = consistencyResult?.explained ?? [];

  const openEntry =
    navigation.openKey === null ? undefined : items.find((item) => item.key === navigation.openKey);
  const sheetOpen = openEntry !== undefined || navigation.sheet !== null;

  const finishedAt = latest(props.styleScan?.scan?.at, aiRun?.at);
  const toneStale = area.tone.stale;
  usePublishedSummary(
    {
      openCounts,
      scanning: style.status === "scanning",
      running: area.running,
      stale: stale.staleCount > 0 || toneStale,
      styleError: style.status === "error" ? (style.error ?? "") : null,
      finishedAt,
      sheetOpen,
    },
    props.onSummary,
  );

  const coverageInput = {
    style: style.report,
    substance: consistencyResult,
    tone: toneResult,
    localTone,
    toneView: tone.view,
    finishedAt,
  };
  const limited = coverageWarning(coverageInput);
  useShellAnnouncementOnChange(area.bar.notes.join(" ") || null);

  const lensLabel = LENSES.find((entry) => entry.lens === lens)?.label ?? "";
  const hasRun = {
    all: style.report !== null,
    style: style.report !== null,
    tone: toneResult !== null,
    substance: consistencyResult !== null && !substanceReadNothing(consistencyResult),
  }[lens];

  const empty = emptyMessage({
    view,
    shown: inView.length,
    resolved,
    hasRun,
    lensLabel: lens === "all" ? null : lensLabel,
  });

  const listProps = {
    statuses: snapshot.statuses,
    nameLens: lens === "all",
    quickFixes: trackedOn,
    busy: writing,
    onOpen: open,
    onQuickFix: quickFix,
    onReopen: undo,
  };

  function updateProfileFromSummary(groupKey: string): void {
    const group = style.report?.variantGroups.find((entry) => entry.groupKey === groupKey);
    if (group === undefined) return;
    const patch = profilePatchForGroup(group, style.report?.variantOccurrences ?? []);
    if (patch !== undefined) adoptProfile(groupKey, patch);
  }

  const link = (kind: ListSheetKind, count?: number): React.ReactNode => (
    <Button key={kind} appearance="transparent" onClick={() => navigation.openSheet(kind)}>
      {`${LIST_SHEET_TITLES[kind]}${count === undefined ? "" : ` (${count})`} ›`}
    </Button>
  );

  const controls = {
    onDirtyChange: navigation.setDirty,
    discard: navigation.discard,
    trackedOff,
  };

  return (
    <div
      ref={navigation.rootRef}
      data-page={lens === "tone" ? "tone" : "workspace"}
      className={styles.root}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || event.defaultPrevented || !sheetOpen) return;
        event.preventDefault();
        navigation.back();
      }}
    >
      <div hidden={sheetOpen}>
        <div className={styles.list}>
          {lens === "style" && !area.running ? null : <RunBar {...area.bar} />}
          <LensTabs
            lens={lens}
            counts={openCounts}
            onSelect={(next) => props.onLensChange?.(next)}
          />
          <StatusLine
            view={view}
            onView={setView}
            resolved={resolved}
            total={lensItems.length}
            onCopyLog={() => {
              void copyText(
                buildReviewLog({
                  items: lensItems,
                  statuses: snapshot.statuses,
                  notes: snapshot.notes,
                }),
              ).then((copied) => report(copied ? LOG_COPIED : LOG_NOT_COPIED));
            }}
          />
          <ListStrip
            warnings={listWarnings({
              trackedOn,
              trackedProblem,
              turnOnTracked,
              staleCount: stale.staleCount,
              toneStale,
              recheck: () => recheck(),
              limited,
              showChecked: () => navigation.openSheet("checked"),
              hasProfile,
              onOpenProfile,
            })}
          />
          {style.status === "idle" || style.status === "scanning" ? (
            <LoadingState label="Checking the document…" />
          ) : null}
          {style.status === "error" ? (
            <div className={styles.links}>
              <p role="alert" className={styles.note}>
                {style.error ?? "The document could not be read."}
              </p>
              <Button appearance="primary" onClick={style.retry}>
                Try again
              </Button>
            </div>
          ) : null}
          {navigation.outcome !== null && !sheetOpen ? (
            <OutcomeLine outcome={navigation.outcome} onUndo={navigation.undo} />
          ) : null}
          <ReviewList items={listed} {...listProps} />
          {empty === null ? null : <p className={styles.note}>{empty}</p>}
          <div className={styles.links}>
            {minor.length > 0 ? link("minor", minor.length) : null}
            {lens !== "style" && explained.length > 0 ? link("explained", explained.length) : null}
            {lens === "all" || lens === "substance"
              ? (["questions", "assumptions"] as const).map((kind) =>
                  argument[kind].length > 0 ? link(kind, argument[kind].length) : null,
                )
              : null}
            {(lens === "all" || lens === "style") && styleRows.length > 0 ? link("style") : null}
            {link("checked")}
          </div>
        </div>
      </div>

      {openEntry !== undefined ? (
        <SheetContent
          item={openEntry}
          status={statusOf(openEntry.key)}
          note={snapshot.notes[openEntry.key]}
          navigation={navigation}
          onSelect={(resolution) => select(openEntry.key, resolution)}
          panel={
            openEntry.engine === "tone"
              ? toneReplacement.panelFor(openEntry.key, controls)
              : openEntry.engine === "substance"
                ? substance.replacement.panelFor(openEntry.key, controls)
                : null
          }
          changed={stale.staleKeys.has(openEntry.key)}
          onRecheck={(edited) => recheck(openEntry.engine, edited)}
          progress={[
            ...area.bar.running.map((line) => `${line.label}: ${line.stage}`),
            ...area.bar.notes,
          ]}
          problems={[
            ...area.bar.errors,
            ...area.bar.failures.map((fail) => `${fail.label} did not finish: ${fail.reason}`),
            ...(style.error === null ? [] : [style.error]),
          ]}
          writing={writing}
          trackedOff={trackedOff}
          choice={choices[openEntry.key]}
          onChoose={(id) => setChoices((current) => ({ ...current, [openEntry.key]: id }))}
          typedNote={queues.typed[openEntry.key] ?? ""}
          onTypedNote={(text) => queues.setTyped(openEntry.key, text)}
        />
      ) : navigation.sheet !== null ? (
        <ListSheet
          kind={navigation.sheet}
          onBack={navigation.back}
          checked={checkedFacts(coverageInput)}
          explained={explained}
          argument={argument}
          refusal={navigation.outcome?.refused === true ? navigation.outcome.text : null}
          documentStyle={{
            rows: styleRows,
            onSelect: open,
            ...(onUpdateProfile === undefined ? {} : { onUpdateProfile: updateProfileFromSummary }),
          }}
          minor={<ReviewList items={minor} {...listProps} />}
        />
      ) : null}
      {profileDialog}
    </div>
  );
}
