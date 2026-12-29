import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Download, Loader2, Lock } from 'lucide-react';
import { WorkspaceLayout } from './components/WorkspaceLayout';
import {
  DailyPlannerCanvas,
  THEME_OPTIONS,
  WEEKDAY_FULL_LABELS,
  WEEKDAY_LETTERS,
  formatHourLabel,
  type TimeFormat,
  type WeekStart,
} from './components/DailyPlannerCanvas';
import type { HostContext, HostTier, PaperSize, ThemeId, ToastNotice } from './types/print';
import {
  DEFAULT_HOST_CONTEXT,
  EXPORT_FALLBACK_TIMEOUT_MS,
  PAPER_CONFIGS,
  createExportRequestId,
  exportSvgStream,
  formatBytes,
  hasReceivedHostInit,
  isStandaloneWindow,
  subscribeExportComplete,
  subscribeHostInit,
} from './utils/printBridge';
import { buildStorageKey, usePersistedFormState } from './utils/formStorage';

type SectionPresetId = 'meals' | 'productivity' | 'wellness';

interface SectionPreset {
  id: SectionPresetId;
  label: string;
  goalHeading: string;
  quadHeadings: [string, string, string, string];
  notesHeading: string;
}

const SECTION_PRESETS: SectionPreset[] = [
  {
    id: 'meals',
    label: 'Meals',
    goalHeading: "Today's Big Goal",
    quadHeadings: ['Breakfast', 'Lunch', 'Dinner', 'Snack'],
    notesHeading: 'Notes',
  },
  {
    id: 'productivity',
    label: 'Productivity',
    goalHeading: "Today's Main Focus",
    quadHeadings: ['Top Priorities', 'Must Do', 'Quick Wins', 'Follow Up'],
    notesHeading: 'Notes & Reflections',
  },
  {
    id: 'wellness',
    label: 'Wellness',
    goalHeading: 'Daily Intention',
    quadHeadings: ['Morning Routine', 'Movement', 'Hydration', 'Evening Wind-Down'],
    notesHeading: 'Gratitude & Notes',
  },
];

const TIME_FORMAT_OPTIONS: { id: TimeFormat; label: string }[] = [
  { id: '12h', label: '12-Hour' },
  { id: '24h', label: '24-Hour' },
  { id: '24h-dot', label: 'Dot 24h' },
];

const START_HOUR_CHOICES = [3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const END_HOUR_CHOICES = [14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24];

interface DailyPlannerFormState extends Record<string, unknown> {
  title: string;
  headerLabel: string;
  headerEntry: string;
  weekStart: WeekStart;
  selectedDayIndex: number | null;
  scheduleHeading: string;
  startHour: number;
  endHour: number;
  timeFormat: TimeFormat;
  goalHeading: string;
  goalText: string;
  quadHeadings: [string, string, string, string];
  notesHeading: string;
  paperSize: PaperSize;
  themeId: ThemeId;
}

const TOOL_SLUG = 'minimalist-daily-planner-maker';
const FORM_STORAGE_KEY = buildStorageKey(TOOL_SLUG, 1);
const SHEET_PAGE_COUNT = 1;

const DEFAULT_FORM_STATE: DailyPlannerFormState = {
  title: 'Daily Planner',
  headerLabel: 'Note:',
  headerEntry: '',
  weekStart: 'monday',
  selectedDayIndex: null,
  scheduleHeading: 'Schedule',
  startHour: 6,
  endHour: 22,
  timeFormat: '12h',
  goalHeading: "Today's Big Goal",
  goalText: '',
  quadHeadings: ['Breakfast', 'Lunch', 'Dinner', 'Snack'],
  notesHeading: 'Notes',
  paperSize: 'letter',
  themeId: 'ink-saver',
};

const VALID_THEME_IDS = new Set<ThemeId>(THEME_OPTIONS.map((option) => option.id));
const VALID_TIME_FORMATS = new Set<TimeFormat>(['12h', '24h', '24h-dot']);

function sanitizeFormState(
  raw: Record<string, unknown>,
  defaults: DailyPlannerFormState
): DailyPlannerFormState {
  const title =
    typeof raw.title === 'string' ? raw.title.slice(0, 48) : defaults.title;
  const headerLabel =
    typeof raw.headerLabel === 'string'
      ? raw.headerLabel.slice(0, 24)
      : defaults.headerLabel;
  const headerEntry =
    typeof raw.headerEntry === 'string'
      ? raw.headerEntry.slice(0, 48)
      : defaults.headerEntry;
  const weekStart: WeekStart =
    raw.weekStart === 'monday' || raw.weekStart === 'sunday'
      ? raw.weekStart
      : defaults.weekStart;
  const selectedDayIndex =
    typeof raw.selectedDayIndex === 'number' &&
    Number.isInteger(raw.selectedDayIndex) &&
    raw.selectedDayIndex >= 0 &&
    raw.selectedDayIndex <= 6
      ? raw.selectedDayIndex
      : null;
  const scheduleHeading =
    typeof raw.scheduleHeading === 'string'
      ? raw.scheduleHeading.slice(0, 28)
      : defaults.scheduleHeading;

  const rawStart =
    typeof raw.startHour === 'number' && Number.isInteger(raw.startHour)
      ? raw.startHour
      : defaults.startHour;
  const rawEnd =
    typeof raw.endHour === 'number' && Number.isInteger(raw.endHour)
      ? raw.endHour
      : defaults.endHour;
  const startHour = Math.max(3, Math.min(12, rawStart));
  const endHour = Math.max(Math.max(14, startHour + 1), Math.min(24, rawEnd));

  const timeFormat: TimeFormat =
    typeof raw.timeFormat === 'string' && VALID_TIME_FORMATS.has(raw.timeFormat as TimeFormat)
      ? (raw.timeFormat as TimeFormat)
      : defaults.timeFormat;

  const goalHeading =
    typeof raw.goalHeading === 'string'
      ? raw.goalHeading.slice(0, 32)
      : defaults.goalHeading;
  const goalText =
    typeof raw.goalText === 'string' ? raw.goalText.slice(0, 180) : defaults.goalText;

  let quadHeadings: [string, string, string, string] = [...defaults.quadHeadings];
  if (Array.isArray(raw.quadHeadings) && raw.quadHeadings.length === 4) {
    quadHeadings = [
      typeof raw.quadHeadings[0] === 'string'
        ? raw.quadHeadings[0].slice(0, 22)
        : defaults.quadHeadings[0],
      typeof raw.quadHeadings[1] === 'string'
        ? raw.quadHeadings[1].slice(0, 22)
        : defaults.quadHeadings[1],
      typeof raw.quadHeadings[2] === 'string'
        ? raw.quadHeadings[2].slice(0, 22)
        : defaults.quadHeadings[2],
      typeof raw.quadHeadings[3] === 'string'
        ? raw.quadHeadings[3].slice(0, 22)
        : defaults.quadHeadings[3],
    ];
  }

  const notesHeading =
    typeof raw.notesHeading === 'string'
      ? raw.notesHeading.slice(0, 30)
      : defaults.notesHeading;

  const paperSize: PaperSize =
    raw.paperSize === 'letter' || raw.paperSize === 'a4'
      ? raw.paperSize
      : defaults.paperSize;

  const themeId: ThemeId =
    typeof raw.themeId === 'string' && VALID_THEME_IDS.has(raw.themeId as ThemeId)
      ? (raw.themeId as ThemeId)
      : defaults.themeId;

  return {
    title,
    headerLabel,
    headerEntry,
    weekStart,
    selectedDayIndex,
    scheduleHeading,
    startHour,
    endHour,
    timeFormat,
    goalHeading,
    goalText,
    quadHeadings,
    notesHeading,
    paperSize,
    themeId,
  };
}

function toSafeFilename(rawTitle: string): string {
  const slug = rawTitle
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return `${slug || TOOL_SLUG}.pdf`;
}

function detectActivePreset(
  goalHeading: string,
  quadHeadings: [string, string, string, string],
  notesHeading: string
): SectionPresetId | null {
  for (const preset of SECTION_PRESETS) {
    if (
      preset.goalHeading === goalHeading &&
      preset.notesHeading === notesHeading &&
      preset.quadHeadings.every((label, idx) => label === quadHeadings[idx])
    ) {
      return preset.id;
    }
  }
  return null;
}

export default function App() {
  const [formState, setFormState] = usePersistedFormState(
    FORM_STORAGE_KEY,
    DEFAULT_FORM_STATE,
    sanitizeFormState
  );
  const {
    title,
    headerLabel,
    headerEntry,
    weekStart,
    selectedDayIndex,
    scheduleHeading,
    startHour,
    endHour,
    timeFormat,
    goalHeading,
    goalText,
    quadHeadings,
    notesHeading,
    paperSize,
    themeId,
  } = formState;
  const pageCount = SHEET_PAGE_COUNT;

  const updateFormField = useCallback(
    <K extends keyof DailyPlannerFormState>(
      field: K,
      value: DailyPlannerFormState[K]
    ) => {
      setFormState((prev) =>
        prev[field] === value ? prev : { ...prev, [field]: value }
      );
    },
    [setFormState]
  );

  const updateQuadHeading = useCallback(
    (index: 0 | 1 | 2 | 3, value: string) => {
      setFormState((prev) => {
        const nextQuads: [string, string, string, string] = [...prev.quadHeadings];
        nextQuads[index] = value;
        return { ...prev, quadHeadings: nextQuads };
      });
    },
    [setFormState]
  );

  const applySectionPreset = useCallback(
    (preset: SectionPreset) => {
      setFormState((prev) => ({
        ...prev,
        goalHeading: preset.goalHeading,
        quadHeadings: [...preset.quadHeadings],
        notesHeading: preset.notesHeading,
      }));
    },
    [setFormState]
  );

  const handleWeekStartChange = useCallback(
    (nextWeekStart: WeekStart) => {
      setFormState((prev) => {
        if (prev.weekStart === nextWeekStart) {
          return prev;
        }
        let nextSelectedDay = prev.selectedDayIndex;
        if (nextSelectedDay !== null) {
          nextSelectedDay =
            nextWeekStart === 'sunday'
              ? (nextSelectedDay + 1) % 7
              : (nextSelectedDay + 6) % 7;
        }
        return {
          ...prev,
          weekStart: nextWeekStart,
          selectedDayIndex: nextSelectedDay,
        };
      });
    },
    [setFormState]
  );

  const [hostContext, setHostContext] = useState<HostContext>(DEFAULT_HOST_CONTEXT);
  const showDevTierToggle = useMemo(
    () => import.meta.env.DEV && isStandaloneWindow(),
    []
  );
  const [devTierOverride, setDevTierOverride] = useState<HostTier | null>(null);
  const [toast, setToast] = useState<ToastNotice | null>(null);
  const [isExporting, setIsExporting] = useState(false);

  const svgRefs = useRef<(SVGSVGElement | null)[]>([]);
  const toastTimerRef = useRef<number | null>(null);
  const isExportingRef = useRef(false);
  const activeExportRef = useRef<{
    requestId: string;
    filename: string;
    pageCount: number;
    paperLabel: string;
  } | null>(null);
  const exportTimerRef = useRef<number | null>(null);
  const exportRafRef = useRef<number | null>(null);
  const afterPrintCleanupRef = useRef<(() => void) | null>(null);

  const clearExportPending = useCallback(() => {
    if (exportTimerRef.current !== null) {
      window.clearTimeout(exportTimerRef.current);
      exportTimerRef.current = null;
    }
    if (exportRafRef.current !== null) {
      window.cancelAnimationFrame(exportRafRef.current);
      exportRafRef.current = null;
    }
    if (afterPrintCleanupRef.current) {
      afterPrintCleanupRef.current();
      afterPrintCleanupRef.current = null;
    }
  }, []);

  useEffect(() => {
    return subscribeHostInit((incoming) => {
      setHostContext(incoming);
    });
  }, []);

  useEffect(() => {
    svgRefs.current.length = pageCount;
  }, [pageCount]);

  useEffect(() => {
    return () => {
      clearExportPending();
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, [clearExportPending]);

  const showToast = useCallback((notice: Omit<ToastNotice, 'id'>) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ id: Date.now(), ...notice });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 5500);
  }, []);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast(null);
  }, []);

  const finishExport = useCallback(
    (notice?: Omit<ToastNotice, 'id'>) => {
      clearExportPending();
      activeExportRef.current = null;
      isExportingRef.current = false;
      setIsExporting(false);
      if (notice) {
        showToast(notice);
      }
    },
    [clearExportPending, showToast]
  );

  useEffect(() => {
    return subscribeExportComplete((event) => {
      if (!isExportingRef.current) {
        return;
      }
      const active = activeExportRef.current;
      if (event.requestId && active?.requestId && event.requestId !== active.requestId) {
        return;
      }

      if (event.status === 'error') {
        finishExport({
          tone: 'error',
          title: 'PDF export failed',
          detail:
            event.message ?? 'Unable to generate your vector PDF. Please try again.',
        });
        return;
      }

      if (event.status === 'cancelled') {
        finishExport(
          event.message
            ? {
                tone: 'info',
                title: 'Export cancelled',
                detail: event.message,
              }
            : undefined
        );
        return;
      }

      const pageWord = active?.pageCount === 1 ? 'page' : 'pages';
      finishExport({
        tone: 'success',
        title: 'Vector PDF downloaded',
        detail:
          event.message ??
          (active
            ? `${active.filename} · ${active.pageCount} ${pageWord} · ${active.paperLabel}`
            : 'Your vector PDF is ready.'),
      });
    });
  }, [finishExport]);

  const handleRegisterSvg = useCallback((pageIndex: number, el: SVGSVGElement | null) => {
    svgRefs.current[pageIndex] = el;
  }, []);

  const handleReset = useCallback(() => {
    setFormState(DEFAULT_FORM_STATE);
    showToast({
      tone: 'info',
      title: 'Planner reset',
      detail:
        'Restored default Daily Planner headings, 6:00 AM–10:00 PM schedule, US Letter, and Ink Saver theme.',
    });
  }, [setFormState, showToast]);

  const paper = PAPER_CONFIGS[paperSize];
  const activeTheme =
    THEME_OPTIONS.find((option) => option.id === themeId) ?? THEME_OPTIONS[0];
  const effectiveTier: HostTier =
    showDevTierToggle && devTierOverride !== null ? devTierOverride : hostContext.tier;
  const showProLock = activeTheme.isPro && effectiveTier === 'free';
  const activePresetId = detectActivePreset(goalHeading, quadHeadings, notesHeading);
  const totalHourRows = endHour - startHour + 1;
  const dayLetters = WEEKDAY_LETTERS[weekStart];
  const dayFullLabels = WEEKDAY_FULL_LABELS[weekStart];

  const handleExport = () => {
    if (isExportingRef.current) {
      return;
    }

    const requestId = createExportRequestId();
    const filename = toSafeFilename(title);
    const activePaper = paper;
    const isProTheme = activeTheme.isPro;

    isExportingRef.current = true;
    setIsExporting(true);
    activeExportRef.current = {
      requestId,
      filename,
      pageCount,
      paperLabel: activePaper.shortLabel,
    };

    exportRafRef.current = window.requestAnimationFrame(() => {
      exportRafRef.current = window.requestAnimationFrame(() => {
        exportRafRef.current = null;
        if (!isExportingRef.current || activeExportRef.current?.requestId !== requestId) {
          return;
        }

        let result;
        try {
          const activeRefs = svgRefs.current.slice(0, pageCount);
          result = exportSvgStream(activeRefs, {
            pageSize: activePaper.id,
            widthPt: activePaper.widthPt,
            heightPt: activePaper.heightPt,
            filename,
            isProTheme,
            requestId,
          });
        } catch {
          finishExport({
            tone: 'error',
            title: 'PDF export failed',
            detail: 'Unable to serialize vector sheets for export. Please try again.',
          });
          return;
        }

        if (!isExportingRef.current || activeExportRef.current?.requestId !== requestId) {
          return;
        }

        if (result.pageCount === 0) {
          finishExport({
            tone: 'error',
            title: 'No printable vector sheets found',
            detail: 'Unable to serialize SVG stream from the preview stage.',
          });
          return;
        }

        const sizeLabel = formatBytes(result.totalBytes);
        const proFlag = isProTheme ? 'Pro theme' : 'Free theme';
        const pageWord = result.pageCount === 1 ? 'page' : 'pages';

        const shouldUseDevPdfDownload =
          import.meta.env.DEV &&
          (result.mode === 'standalone' ||
            (result.mode === 'iframe' && !hasReceivedHostInit()));

        if (import.meta.env.DEV && shouldUseDevPdfDownload) {
          void (async () => {
            try {
              const { exportDevVectorPdf } = await import('./utils/devPdfExport');
              const pdfResult = await exportDevVectorPdf(result.payload);
              if (!isExportingRef.current || activeExportRef.current?.requestId !== requestId) {
                return;
              }
              finishExport({
                tone: 'success',
                title: 'Vector PDF downloaded',
                detail: `${pdfResult.filename} · ${pdfResult.pageCount} ${pageWord} · ${activePaper.shortLabel} · ${formatBytes(pdfResult.pdfBytes)}`,
              });
            } catch {
              if (!isExportingRef.current || activeExportRef.current?.requestId !== requestId) {
                return;
              }
              finishExport({
                tone: 'error',
                title: 'PDF export failed',
                detail: 'Unable to compile your vector PDF in dev mode. Please try again.',
              });
            }
          })();
          return;
        }

        if (result.mode === 'standalone') {
          const completeStandalone = () => {
            finishExport({
              tone: 'success',
              title: 'Vector SVG stream generated',
              detail: `${result.pageCount} ${pageWord} · ${activePaper.shortLabel} · ${proFlag} · ${sizeLabel}`,
            });
          };

          const handleAfterPrint = () => {
            completeStandalone();
          };
          window.addEventListener('afterprint', handleAfterPrint, { once: true });
          afterPrintCleanupRef.current = () => {
            window.removeEventListener('afterprint', handleAfterPrint);
          };

          if (typeof window.print === 'function') {
            window.print();
          }

          exportTimerRef.current = window.setTimeout(() => {
            completeStandalone();
          }, 500);
          return;
        }

        const bridgeTitle =
          result.mode === 'iframe'
            ? 'Sent to PrintReady host'
            : result.mode === 'android'
              ? 'Sent to Android print bridge'
              : 'Sent to iOS print bridge';

        exportTimerRef.current = window.setTimeout(() => {
          finishExport({
            tone: 'info',
            title: bridgeTitle,
            detail: `${result.pageCount} ${pageWord} · ${activePaper.shortLabel} · ${sizeLabel}`,
          });
        }, EXPORT_FALLBACK_TIMEOUT_MS);
      });
    });
  };

  const headerActions = (
    <>
      <span className="text-xs font-medium text-slate-500 sm:hidden">Paper Size</span>

      <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
        {showDevTierToggle ? (
          <div
            role="group"
            aria-label="Simulate host tier"
            className="inline-flex items-center gap-0.5 p-1 bg-slate-200/70 sm:bg-slate-100 border border-slate-200/90 sm:border-slate-200/80 rounded-xl shrink-0"
          >
            {(['free', 'pro'] as const).map((tierValue) => {
              const active = effectiveTier === tierValue;
              return (
                <button
                  key={tierValue}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setDevTierOverride(tierValue)}
                  className={`min-h-[28px] sm:min-h-[30px] px-2.5 py-1 rounded-lg text-xs font-medium capitalize transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 ${
                    active
                      ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tierValue}
                </button>
              );
            })}
          </div>
        ) : null}

        <div
          role="group"
          aria-label="Paper size"
          className="inline-flex items-center gap-0.5 p-1 bg-slate-200/70 sm:bg-slate-100 border border-slate-200/90 sm:border-slate-200/80 rounded-xl shrink-0"
        >
          {(['letter', 'a4'] as PaperSize[]).map((sizeKey) => {
            const cfg = PAPER_CONFIGS[sizeKey];
            const isSelected = paperSize === sizeKey;
            return (
              <button
                key={sizeKey}
                type="button"
                aria-pressed={isSelected}
                onClick={() => updateFormField('paperSize', sizeKey)}
                className={`min-h-[28px] sm:min-h-[30px] px-2.5 sm:px-3 py-1 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 ${
                  isSelected
                    ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cfg.shortLabel}
              </button>
            );
          })}
        </div>
      </div>
    </>
  );

  const primaryAction = (
    <button
      type="button"
      onClick={handleExport}
      disabled={isExporting}
      aria-busy={isExporting}
      className="w-full lg:w-auto lg:min-w-[204px] min-h-[42px] lg:min-h-[40px] px-4 py-2 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 active:bg-slate-950 disabled:bg-slate-900/75 disabled:text-white/90 disabled:hover:bg-slate-900/75 disabled:cursor-not-allowed shadow-xs transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap touch-manipulation cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
    >
      {isExporting ? (
        <Loader2 className="w-4 h-4 text-slate-200 shrink-0 animate-spin" aria-hidden="true" />
      ) : showProLock ? (
        <Lock className="w-4 h-4 text-slate-300 shrink-0" aria-hidden="true" />
      ) : (
        <Download className="w-4 h-4 text-slate-200 shrink-0" aria-hidden="true" />
      )}
      <span className="truncate">
        {isExporting ? 'Generating PDF...' : 'Download Vector PDF'}
      </span>
    </button>
  );

  const inputClass =
    'w-full min-h-[40px] px-3 py-2 text-base lg:text-sm text-slate-900 bg-slate-50/70 border border-slate-300 rounded-xl placeholder:text-slate-400 hover:border-slate-400 focus:bg-white focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:outline-none transition-colors';

  const controls = (
    <>
      {/* 1. Planner Header */}
      <section aria-labelledby="section-header" className="space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <h2 id="section-header" className="text-xs font-semibold text-slate-900">
            1. Planner Header
          </h2>
          <button
            type="button"
            onClick={handleReset}
            className="text-xs font-medium text-slate-400 hover:text-slate-900 transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 rounded px-1 py-0.5"
          >
            Reset
          </button>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="planner-title" className="text-xs font-medium text-slate-700">
              Planner Title
            </label>
            <span className="text-[11px] text-slate-400 font-mono font-tabular">
              {title.length}/48
            </span>
          </div>
          <input
            id="planner-title"
            type="text"
            value={title}
            maxLength={48}
            onChange={(e) => updateFormField('title', e.target.value)}
            placeholder="Daily Planner"
            className={inputClass}
          />
        </div>

        <div className="grid grid-cols-12 gap-2.5">
          <div className="col-span-5 space-y-1.5">
            <label htmlFor="header-label" className="text-xs font-medium text-slate-700 block">
              Header Label
            </label>
            <input
              id="header-label"
              type="text"
              value={headerLabel}
              maxLength={24}
              onChange={(e) => updateFormField('headerLabel', e.target.value)}
              placeholder="Note:"
              className={inputClass}
            />
          </div>
          <div className="col-span-7 space-y-1.5">
            <div className="flex items-center justify-between gap-1">
              <label htmlFor="header-entry" className="text-xs font-medium text-slate-700 truncate">
                Date / Note (Optional)
              </label>
              <span className="text-[11px] text-slate-400 font-mono font-tabular shrink-0">
                {headerEntry.length}/48
              </span>
            </div>
            <input
              id="header-entry"
              type="text"
              value={headerEntry}
              maxLength={48}
              onChange={(e) => updateFormField('headerEntry', e.target.value)}
              placeholder="Blank to handwrite"
              className={inputClass}
            />
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-700">
              Weekday Highlight (Optional)
            </span>
            <div
              role="group"
              aria-label="Week start day"
              className="inline-flex items-center gap-0.5 bg-slate-100 p-0.5 rounded-lg border border-slate-200/80"
            >
              {(['monday', 'sunday'] as WeekStart[]).map((startKey) => {
                const isSelected = weekStart === startKey;
                return (
                  <button
                    key={startKey}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => handleWeekStartChange(startKey)}
                    className={`px-2 py-0.5 rounded-md text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 ${
                      isSelected
                        ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {startKey === 'monday' ? 'Mon Start' : 'Sun Start'}
                  </button>
                );
              })}
            </div>
          </div>

          <div
            role="group"
            aria-label="Highlight weekday on sheet"
            className="grid grid-cols-7 gap-1.5"
          >
            {dayLetters.map((letter, idx) => {
              const isActive = selectedDayIndex === idx;
              return (
                <button
                  key={`${weekStart}-${idx}`}
                  type="button"
                  aria-pressed={isActive}
                  aria-label={`Highlight ${dayFullLabels[idx]}`}
                  onClick={() =>
                    updateFormField('selectedDayIndex', isActive ? null : idx)
                  }
                  className={`min-h-[36px] rounded-xl text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 ${
                    isActive
                      ? 'bg-slate-900 text-white border border-slate-900'
                      : 'bg-slate-50/70 text-slate-700 border border-slate-200 hover:border-slate-300 hover:bg-slate-100'
                  }`}
                >
                  {letter}
                </button>
              );
            })}
          </div>
          {selectedDayIndex !== null ? (
            <div className="flex items-center justify-between text-[11px] text-slate-500">
              <span>Circled: {dayFullLabels[selectedDayIndex]}</span>
              <button
                type="button"
                onClick={() => updateFormField('selectedDayIndex', null)}
                className="text-slate-500 hover:text-slate-900 font-medium cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 rounded"
              >
                Clear day
              </button>
            </div>
          ) : null}
        </div>
      </section>

      <div className="border-t border-slate-100" />

      {/* 2. Schedule Hours */}
      <section aria-labelledby="section-schedule" className="space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <h2 id="section-schedule" className="text-xs font-semibold text-slate-900">
            2. Schedule Hours
          </h2>
          <span className="text-[11px] text-slate-500 font-tabular whitespace-nowrap">
            {totalHourRows} hourly rows
          </span>
        </div>

        <div className="space-y-1.5">
          <span className="text-xs font-medium text-slate-700 block">Time Format</span>
          <div
            role="group"
            aria-label="Schedule time format"
            className="grid grid-cols-3 gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200/80"
          >
            {TIME_FORMAT_OPTIONS.map((option) => {
              const isSelected = timeFormat === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => updateFormField('timeFormat', option.id)}
                  className={`min-h-[32px] px-2 py-1 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 ${
                    isSelected
                      ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="space-y-1.5">
            <label htmlFor="start-hour" className="text-xs font-medium text-slate-700 block">
              Start Hour
            </label>
            <select
              id="start-hour"
              value={startHour}
              onChange={(e) => {
                const nextStart = Number(e.target.value);
                setFormState((prev) => ({
                  ...prev,
                  startHour: nextStart,
                  endHour: Math.max(prev.endHour, nextStart + 2),
                }));
              }}
              className={`${inputClass} font-tabular`}
            >
              {START_HOUR_CHOICES.map((hour) => (
                <option key={hour} value={hour}>
                  {formatHourLabel(hour, timeFormat)}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="end-hour" className="text-xs font-medium text-slate-700 block">
              End Hour
            </label>
            <select
              id="end-hour"
              value={endHour}
              onChange={(e) => updateFormField('endHour', Number(e.target.value))}
              className={`${inputClass} font-tabular`}
            >
              {END_HOUR_CHOICES.map((hour) => (
                <option key={hour} value={hour}>
                  {formatHourLabel(hour, timeFormat)}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="schedule-heading" className="text-xs font-medium text-slate-700">
              Schedule Heading
            </label>
            <span className="text-[11px] text-slate-400 font-mono font-tabular">
              {scheduleHeading.length}/28
            </span>
          </div>
          <input
            id="schedule-heading"
            type="text"
            value={scheduleHeading}
            maxLength={28}
            onChange={(e) => updateFormField('scheduleHeading', e.target.value)}
            placeholder="Schedule"
            className={inputClass}
          />
        </div>
      </section>

      <div className="border-t border-slate-100" />

      {/* 3. Right-Column Sections */}
      <section aria-labelledby="section-blocks" className="space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <h2 id="section-blocks" className="text-xs font-semibold text-slate-900">
            3. Right-Column Sections
          </h2>
          <span className="text-[11px] text-slate-500 whitespace-nowrap">
            {activePresetId
              ? SECTION_PRESETS.find((p) => p.id === activePresetId)?.label
              : 'Custom'}
          </span>
        </div>

        <div
          role="group"
          aria-label="Right-column layout preset"
          className="grid grid-cols-3 gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200/80"
        >
          {SECTION_PRESETS.map((preset) => {
            const isSelected = activePresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => applySectionPreset(preset)}
                className={`min-h-[32px] px-2 py-1 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 ${
                  isSelected
                    ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="goal-heading" className="text-xs font-medium text-slate-700">
              Top Focus Heading
            </label>
            <span className="text-[11px] text-slate-400 font-mono font-tabular">
              {goalHeading.length}/32
            </span>
          </div>
          <input
            id="goal-heading"
            type="text"
            value={goalHeading}
            maxLength={32}
            onChange={(e) => updateFormField('goalHeading', e.target.value)}
            placeholder="Today's Big Goal"
            className={inputClass}
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="goal-text" className="text-xs font-medium text-slate-700">
              Pre-fill Goal (Optional)
            </label>
            <span className="text-[11px] text-slate-400 font-mono font-tabular">
              {goalText.length}/180
            </span>
          </div>
          <textarea
            id="goal-text"
            rows={2}
            value={goalText}
            maxLength={180}
            onChange={(e) => updateFormField('goalText', e.target.value)}
            placeholder="Leave blank to handwrite, or enter a goal to print"
            className="w-full px-3 py-2 text-base lg:text-sm text-slate-900 bg-slate-50/70 border border-slate-300 rounded-xl placeholder:text-slate-400 hover:border-slate-400 focus:bg-white focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:outline-none transition-colors resize-none"
          />
        </div>

        <div className="space-y-1.5">
          <span className="text-xs font-medium text-slate-700 block">
            2 × 2 Grid Headings
          </span>
          <div className="grid grid-cols-2 gap-2">
            {([0, 1, 2, 3] as const).map((idx) => {
              const slotPlaceholders = ['Breakfast', 'Lunch', 'Dinner', 'Snack'];
              const slotAriaLabels = [
                'Top-left grid heading',
                'Top-right grid heading',
                'Bottom-left grid heading',
                'Bottom-right grid heading',
              ];
              return (
                <input
                  key={idx}
                  type="text"
                  aria-label={slotAriaLabels[idx]}
                  value={quadHeadings[idx]}
                  maxLength={22}
                  onChange={(e) => updateQuadHeading(idx, e.target.value)}
                  placeholder={slotPlaceholders[idx]}
                  className={inputClass}
                />
              );
            })}
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="notes-heading" className="text-xs font-medium text-slate-700">
              Bottom Notes Heading
            </label>
            <span className="text-[11px] text-slate-400 font-mono font-tabular">
              {notesHeading.length}/30
            </span>
          </div>
          <input
            id="notes-heading"
            type="text"
            value={notesHeading}
            maxLength={30}
            onChange={(e) => updateFormField('notesHeading', e.target.value)}
            placeholder="Notes"
            className={inputClass}
          />
        </div>
      </section>

      <div className="border-t border-slate-100" />

      {/* 4. Print Themes */}
      <section aria-labelledby="section-theme" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 id="section-theme" className="text-xs font-semibold text-slate-900">
            4. Print Themes
          </h2>
          <span className="text-[11px] text-slate-500 whitespace-nowrap">
            Live preview
          </span>
        </div>

        <div role="radiogroup" aria-label="Print theme" className="space-y-2.5">
          {THEME_OPTIONS.map((option) => {
            const isSelected = themeId === option.id;
            return (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                onClick={() => updateFormField('themeId', option.id)}
                className={`w-full p-3 rounded-xl border-2 text-left transition-colors flex items-center gap-3 cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 ${
                  isSelected
                    ? 'border-slate-900 bg-slate-50/90 shadow-[0_1px_2px_rgba(15,23,42,0.06)]'
                    : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/50'
                }`}
              >
                <div
                  className="w-10 h-10 rounded-lg border border-slate-200 bg-white flex items-center justify-center shrink-0"
                  aria-hidden="true"
                >
                  <div className="flex items-center gap-1">
                    {option.swatchClasses.map((bgClass, idx) => (
                      <span
                        key={idx}
                        className={`w-2 h-5 rounded-xs border border-slate-900/10 block ${bgClass}`}
                      />
                    ))}
                  </div>
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-semibold text-slate-900 whitespace-nowrap">
                      {option.name}
                    </span>
                    <span aria-hidden="true" className="text-slate-300">
                      ·
                    </span>
                    <span
                      className={`text-[11px] font-medium whitespace-nowrap ${
                        option.isPro ? 'text-slate-700' : 'text-slate-500'
                      }`}
                    >
                      {option.isPro ? 'Pro' : 'Free'}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-500 leading-snug">
                    {option.description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </>
  );

  const proNotice = showProLock ? (
    <div className="bg-amber-50/90 border-b border-amber-200/90 px-4 sm:px-6 py-2 flex items-center gap-2 text-xs text-amber-950">
      <Lock className="w-3.5 h-3.5 text-amber-700 shrink-0" aria-hidden="true" />
      <p className="leading-snug min-w-0">
        <span className="font-semibold">Pro Theme</span>
        <span aria-hidden="true" className="mx-1.5 text-amber-400">
          ·
        </span>
        <span>Free to preview, Pro required to download.</span>
      </p>
    </div>
  ) : undefined;

  const printGuide = (
    <section
      aria-labelledby="print-guide-heading"
      className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 text-xs text-slate-600"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-100">
        <h2 id="print-guide-heading" className="text-sm font-semibold text-slate-900">
          Print &amp; Paper Guide
        </h2>
        <span className="text-[11px] text-slate-500 font-tabular">
          Recommended · 24–32 lb (90–120 gsm) smooth paper
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 leading-relaxed">
        <div>
          <strong className="text-slate-900 font-semibold block mb-0.5">
            1. Print at 100% / Actual Size
          </strong>
          Disable &ldquo;Fit to Page&rdquo; or &ldquo;Shrink to Fit&rdquo; so your hourly rows,
          notes lines, and 0.5 in margins print at exact scale.
        </div>
        <div>
          <strong className="text-slate-900 font-semibold block mb-0.5">
            2. Binder &amp; Clipboard Ready
          </strong>
          Every page keeps a clean 36 pt (12.7 mm) safe margin on all sides—ideal for desk
          clipboards, discbound punches, or 3-ring binders.
        </div>
        <div>
          <strong className="text-slate-900 font-semibold block mb-0.5">
            3. Smooth Pen-Friendly Stock
          </strong>
          Use 28–32 lb (105–120 gsm) bright or warm cream paper to prevent gel or fountain pen
          bleed-through across crisp vector hairlines.
        </div>
      </div>
    </section>
  );

  return (
    <WorkspaceLayout
      toolTitle="Minimalist Daily Planner Maker"
      toolSubtitle="Customize schedule hours, goals, meal blocks & print themes"
      paper={paper}
      pageCount={pageCount}
      controls={controls}
      headerActions={headerActions}
      primaryAction={primaryAction}
      proNotice={proNotice}
      printGuide={printGuide}
      toast={toast}
      onDismissToast={dismissToast}
      renderPreview={(sheetWidthClass) => (
        <DailyPlannerCanvas
          title={title}
          headerLabel={headerLabel}
          headerEntry={headerEntry}
          weekStart={weekStart}
          selectedDayIndex={selectedDayIndex}
          scheduleHeading={scheduleHeading}
          startHour={startHour}
          endHour={endHour}
          timeFormat={timeFormat}
          goalHeading={goalHeading}
          goalText={goalText}
          quadHeadings={quadHeadings}
          notesHeading={notesHeading}
          paper={paper}
          themeId={themeId}
          hostTier={effectiveTier}
          sheetWidthClass={sheetWidthClass}
          onRegisterSvg={handleRegisterSvg}
        />
      )}
    />
  );
}
