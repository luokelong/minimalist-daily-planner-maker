import React from 'react';
import type { HostTier, PaperConfig, ThemeId, ThemeOption } from '../types/print';

export type TimeFormat = '12h' | '24h' | '24h-dot';
export type WeekStart = 'monday' | 'sunday';

export const THEME_OPTIONS: ThemeOption[] = [
  {
    id: 'ink-saver',
    name: 'Ink Saver',
    description: 'Crisp black & white open grid for everyday printing',
    isPro: false,
    swatchClasses: ['bg-[#FFFFFF]', 'bg-[#111111]', 'bg-[#CCCCCC]'],
  },
  {
    id: 'warm-espresso',
    name: 'Warm Espresso',
    description: 'Soft alabaster paper with cocoa ink & editorial serif',
    isPro: true,
    swatchClasses: ['bg-[#F4F1EC]', 'bg-[#6B534B]', 'bg-[#D6CCC5]'],
  },
  {
    id: 'sage-linen',
    name: 'Sage Linen',
    description: 'Calm botanical sage paper with deep eucalyptus ink',
    isPro: true,
    swatchClasses: ['bg-[#F3F5F1]', 'bg-[#3A4F41]', 'bg-[#CBD5CE]'],
  },
  {
    id: 'classic-navy',
    name: 'Classic Navy',
    description: 'Bright white sheet with refined navy rules & serif headings',
    isPro: true,
    swatchClasses: ['bg-[#FFFFFF]', 'bg-[#1B365D]', 'bg-[#CBD5E1]'],
  },
];

interface PlannerVectorPalette {
  pageFill: string;
  titleInk: string;
  headingInk: string;
  bodyInk: string;
  mutedInk: string;
  primaryRule: string;
  hairline: string;
  titleFont: string;
  headingFont: string;
  bodyFont: string;
}

const THEME_PALETTES: Record<ThemeId, PlannerVectorPalette> = {
  'ink-saver': {
    pageFill: '#FFFFFF',
    titleInk: '#111111',
    headingInk: '#111111',
    bodyInk: '#222222',
    mutedInk: '#555555',
    primaryRule: '#111111',
    hairline: '#CCCCCC',
    titleFont: '"Helvetica", Arial, sans-serif',
    headingFont: '"Helvetica", Arial, sans-serif',
    bodyFont: '"Helvetica", Arial, sans-serif',
  },
  'warm-espresso': {
    pageFill: '#F4F1EC',
    titleInk: '#6B534B',
    headingInk: '#6B534B',
    bodyInk: '#5A453E',
    mutedInk: '#7E6860',
    primaryRule: '#785E56',
    hairline: '#D6CCC5',
    titleFont: '"Times", Georgia, serif',
    headingFont: '"Times", Georgia, serif',
    bodyFont: '"Helvetica", Arial, sans-serif',
  },
  'sage-linen': {
    pageFill: '#F3F5F1',
    titleInk: '#3A4F41',
    headingInk: '#3A4F41',
    bodyInk: '#465B4D',
    mutedInk: '#65796B',
    primaryRule: '#566E5E',
    hairline: '#CBD5CE',
    titleFont: '"Helvetica", Arial, sans-serif',
    headingFont: '"Helvetica", Arial, sans-serif',
    bodyFont: '"Helvetica", Arial, sans-serif',
  },
  'classic-navy': {
    pageFill: '#FFFFFF',
    titleInk: '#1B365D',
    headingInk: '#1B365D',
    bodyInk: '#2D4363',
    mutedInk: '#556987',
    primaryRule: '#1B365D',
    hairline: '#CBD5E1',
    titleFont: '"Times", Georgia, serif',
    headingFont: '"Times", Georgia, serif',
    bodyFont: '"Helvetica", Arial, sans-serif',
  },
};

export const WEEKDAY_LETTERS: Record<WeekStart, readonly string[]> = {
  monday: ['M', 'T', 'W', 'T', 'F', 'S', 'S'],
  sunday: ['S', 'M', 'T', 'W', 'T', 'F', 'S'],
};

export const WEEKDAY_FULL_LABELS: Record<WeekStart, readonly string[]> = {
  monday: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
  sunday: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
};

export function formatHourLabel(hour: number, format: TimeFormat): string {
  const padded = String(hour).padStart(2, '0');
  if (format === '24h') {
    return `${padded}:00`;
  }
  if (format === '24h-dot') {
    return `${padded}.00`;
  }
  if (hour === 0 || hour === 24) {
    return '12:00 AM';
  }
  if (hour === 12) {
    return '12:00 PM';
  }
  if (hour < 12) {
    return `${hour}:00 AM`;
  }
  return `${hour - 12}:00 PM`;
}

function clampText(text: string, maxChars: number): string {
  const cleaned = text.trim();
  if (cleaned.length <= maxChars) {
    return cleaned;
  }
  return `${cleaned.slice(0, maxChars - 1).trimEnd()}…`;
}

function wrapTextLines(text: string, maxCharsPerLine: number, maxLines: number): string[] {
  const paragraphs = text
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.trim());

  const lines: string[] = [];

  for (const paragraph of paragraphs) {
    if (lines.length >= maxLines) {
      break;
    }
    if (!paragraph) {
      if (lines.length > 0) {
        lines.push('');
      }
      continue;
    }

    const words = paragraph.split(/\s+/);
    let current = '';

    for (const word of words) {
      if (!current) {
        if (word.length <= maxCharsPerLine) {
          current = word;
        } else {
          let remaining = word;
          while (remaining.length > maxCharsPerLine && lines.length < maxLines) {
            lines.push(remaining.slice(0, maxCharsPerLine));
            remaining = remaining.slice(maxCharsPerLine);
          }
          current = remaining;
        }
      } else if (current.length + 1 + word.length <= maxCharsPerLine) {
        current = `${current} ${word}`;
      } else {
        lines.push(current);
        if (lines.length >= maxLines) {
          current = '';
          break;
        }
        current = word.length <= maxCharsPerLine ? word : word.slice(0, maxCharsPerLine);
      }
    }

    if (current && lines.length < maxLines) {
      lines.push(current);
    }
  }

  return lines.slice(0, maxLines);
}

export interface DailyPlannerCanvasProps {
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
  paper: PaperConfig;
  themeId: ThemeId;
  hostTier?: HostTier;
  sheetWidthClass?: string;
  onRegisterSvg: (pageIndex: number, el: SVGSVGElement | null) => void;
}

export function DailyPlannerCanvas({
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
  paper,
  themeId,
  hostTier = 'free',
  sheetWidthClass = 'sheet-fit-letter',
  onRegisterSvg,
}: DailyPlannerCanvasProps) {
  const palette = THEME_PALETTES[themeId];
  const activeTheme =
    THEME_OPTIONS.find((option) => option.id === themeId) ?? THEME_OPTIONS[0];
  const showFreeWatermark = hostTier !== 'pro' && !activeTheme.isPro;

  const { widthPt, heightPt, marginPt } = paper;
  const innerX = marginPt;
  const innerY = marginPt;
  const innerW = widthPt - marginPt * 2;
  const innerH = heightPt - marginPt * 2;
  const innerRightX = innerX + innerW;
  const centerX = widthPt / 2;

  // Header geometry
  const titleY = innerY + 28;
  const subRowY = innerY + 62;
  const gridTopY = innerY + 78;
  const footerBaselineY = innerY + innerH - 3;
  const gridBottomY = innerY + innerH - 22;

  // Two-column split (mirrors reference 50/50 open-grid proportions)
  const splitX = Number((innerX + innerW * 0.495).toFixed(2));
  const rightColW = innerRightX - splitX;
  const rightPadX = 11;
  const rightTextX = splitX + rightPadX;

  // Schedule rows
  const safeStart = Math.max(0, Math.min(22, Math.floor(startHour)));
  const safeEnd = Math.max(safeStart + 1, Math.min(24, Math.floor(endHour)));
  const hours = Array.from(
    { length: safeEnd - safeStart + 1 },
    (_, idx) => safeStart + idx
  );

  const scheduleHeaderH = 26;
  const scheduleRowsTopY = gridTopY + scheduleHeaderH;
  const scheduleBodyH = gridBottomY - scheduleRowsTopY;
  const rowH = scheduleBodyH / hours.length;
  const timeFontSize = rowH >= 32 ? 9.5 : rowH >= 24 ? 9 : 8.5;

  // Right-column 3-zone vertical alignment snapped cleanly to schedule row lines
  const goalEndRowIdx = Math.max(2, Math.round(hours.length * 0.34));
  const quadEndRowIdx = Math.min(
    hours.length - 3,
    Math.max(goalEndRowIdx + 3, Math.round(hours.length * 0.7))
  );

  const goalBottomY = Number((scheduleRowsTopY + goalEndRowIdx * rowH).toFixed(2));
  const quadBottomY = Number((scheduleRowsTopY + quadEndRowIdx * rowH).toFixed(2));

  // 2x2 Quad grid geometry
  const quadMidX = Number((splitX + rightColW / 2).toFixed(2));
  const quadMidY = Number(((goalBottomY + quadBottomY) / 2).toFixed(2));

  // Bottom Notes writing lines (aligned seamlessly with schedule hairlines when >= 4 rows)
  const remainingScheduleRows = hours.length - quadEndRowIdx;
  const notesLineYs: number[] = [];
  if (remainingScheduleRows >= 4) {
    for (let k = 1; k < remainingScheduleRows; k += 1) {
      notesLineYs.push(
        Number((scheduleRowsTopY + (quadEndRowIdx + k) * rowH).toFixed(2))
      );
    }
  } else {
    const notesHeaderLineY = quadBottomY + 24;
    const notesWritingH = gridBottomY - notesHeaderLineY;
    const fallbackLineCount = 4;
    notesLineYs.push(Number(notesHeaderLineY.toFixed(2)));
    for (let k = 1; k < fallbackLineCount; k += 1) {
      notesLineYs.push(
        Number(
          (notesHeaderLineY + (notesWritingH / fallbackLineCount) * k).toFixed(2)
        )
      );
    }
  }

  // Weekday strip on right half of header sub-row
  const dayLetters = WEEKDAY_LETTERS[weekStart];
  const dayStripStartX = splitX + 16;
  const dayStripEndX = innerRightX - 10;
  const dayStepX = (dayStripEndX - dayStripStartX) / 6;

  // Clean display copy
  const displayTitle = clampText(title || 'Daily Planner', 36);
  const displayHeaderLabel = clampText(headerLabel || 'Note:', 20);
  const displayHeaderEntry = clampText(headerEntry, 44);
  const displayScheduleHeading = clampText(scheduleHeading || 'Schedule', 24);
  const displayGoalHeading = clampText(goalHeading || "Today's Big Goal", 28);
  const displayNotesHeading = clampText(notesHeading || 'Notes', 26);
  const displayQuad: [string, string, string, string] = [
    clampText(quadHeadings[0] || 'Breakfast', 18),
    clampText(quadHeadings[1] || 'Lunch', 18),
    clampText(quadHeadings[2] || 'Dinner', 18),
    clampText(quadHeadings[3] || 'Snack', 18),
  ];

  // Goal optional pre-fill wrapping calibrated to right column inner width
  const goalInnerStartY = goalBottomY - gridTopY > 70 ? gridTopY + 42 : gridTopY + 34;
  const goalLineHeight = 15.5;
  const availableGoalH = Math.max(0, goalBottomY - goalInnerStartY - 10);
  const maxGoalLines = Math.max(1, Math.floor(availableGoalH / goalLineHeight));
  const goalWrappedLines = goalText.trim()
    ? wrapTextLines(goalText, 40, maxGoalLines)
    : [];

  // Approximate label width so optional header entry follows label cleanly
  const estimatedLabelOffset = Math.min(
    110,
    Math.max(38, displayHeaderLabel.length * 6.4 + 8)
  );

  const aspectClass =
    paper.id === 'a4' ? 'aspect-[595.28/841.89]' : 'aspect-[612/792]';

  return (
    <div
      className={`print-sheet-frame mx-auto shrink-0 overflow-hidden ${aspectClass} ${sheetWidthClass} bg-white shadow-[0_12px_32px_rgba(15,23,42,0.12),0_2px_6px_rgba(15,23,42,0.06)] ring-1 ring-slate-900/8`}
    >
      <svg
        ref={(el) => onRegisterSvg(0, el)}
        xmlns="http://www.w3.org/2000/svg"
        width={widthPt}
        height={heightPt}
        viewBox={`0 0 ${widthPt} ${heightPt}`}
        preserveAspectRatio="xMidYMid meet"
        className="w-full h-auto block"
        role="img"
        aria-label={`${displayTitle} printable daily planner (${paper.shortLabel})`}
      >
        {/* Full-bleed flat paper sheet fill */}
        <rect x={0} y={0} width={widthPt} height={heightPt} fill={palette.pageFill} />

        {/* Main Planner Title */}
        <text
          x={innerX}
          y={titleY}
          fill={palette.titleInk}
          fontFamily={palette.titleFont}
          fontSize={27}
          fontWeight={700}
          letterSpacing={-0.2}
          dominantBaseline="alphabetic"
        >
          {displayTitle}
        </text>

        {/* Sub-header Left: Label + Optional Pre-filled Note/Date */}
        <text
          x={innerX}
          y={subRowY}
          fill={palette.headingInk}
          fontFamily={palette.headingFont}
          fontSize={11.5}
          fontWeight={700}
          dominantBaseline="alphabetic"
        >
          {displayHeaderLabel}
        </text>

        {displayHeaderEntry ? (
          <text
            x={Number((innerX + estimatedLabelOffset).toFixed(2))}
            y={subRowY}
            fill={palette.bodyInk}
            fontFamily={palette.bodyFont}
            fontSize={10.5}
            fontWeight={400}
            dominantBaseline="alphabetic"
          >
            {displayHeaderEntry}
          </text>
        ) : null}

        {/* Sub-header Right: Weekday Strip (M T W T F S S or S M T W T F S) */}
        <g>
          {dayLetters.map((letter, idx) => {
            const cx = Number((dayStripStartX + idx * dayStepX).toFixed(2));
            const isActiveDay = selectedDayIndex === idx;
            return (
              <g key={`${weekStart}-${idx}`}>
                {isActiveDay ? (
                  <circle
                    cx={cx}
                    cy={Number((subRowY - 3.6).toFixed(2))}
                    r={9.5}
                    fill="none"
                    stroke={palette.primaryRule}
                    strokeWidth={1.15}
                  />
                ) : null}
                <text
                  x={cx}
                  y={subRowY}
                  fill={palette.headingInk}
                  fontFamily={palette.headingFont}
                  fontSize={11}
                  fontWeight={700}
                  textAnchor="middle"
                  dominantBaseline="alphabetic"
                >
                  {letter}
                </text>
              </g>
            );
          })}
        </g>

        {/* Primary Structural Rules (Open-Grid Minimalism — No Outer Box Frame) */}
        <line
          x1={innerX}
          y1={gridTopY}
          x2={innerRightX}
          y2={gridTopY}
          stroke={palette.primaryRule}
          strokeWidth={1.35}
        />
        <line
          x1={innerX}
          y1={gridBottomY}
          x2={innerRightX}
          y2={gridBottomY}
          stroke={palette.primaryRule}
          strokeWidth={1.35}
        />
        <line
          x1={splitX}
          y1={gridTopY}
          x2={splitX}
          y2={gridBottomY}
          stroke={palette.primaryRule}
          strokeWidth={1.35}
        />

        {/* Left Column: Schedule Heading & Hourly Grid */}
        <text
          x={innerX}
          y={Number((gridTopY + 18).toFixed(2))}
          fill={palette.headingInk}
          fontFamily={palette.headingFont}
          fontSize={11.5}
          fontWeight={700}
          dominantBaseline="alphabetic"
        >
          {displayScheduleHeading}
        </text>
        <line
          x1={innerX}
          y1={scheduleRowsTopY}
          x2={splitX}
          y2={scheduleRowsTopY}
          stroke={palette.hairline}
          strokeWidth={0.65}
        />

        <g>
          {hours.map((hour, idx) => {
            const rowTopY = scheduleRowsTopY + idx * rowH;
            const rowBaselineY = Number(
              (rowTopY + rowH / 2 + timeFontSize * 0.34).toFixed(2)
            );
            const dividerY = Number((rowTopY + rowH).toFixed(2));

            return (
              <g key={hour}>
                <text
                  x={innerX}
                  y={rowBaselineY}
                  fill={palette.bodyInk}
                  fontFamily={palette.bodyFont}
                  fontSize={timeFontSize}
                  fontWeight={600}
                  dominantBaseline="alphabetic"
                >
                  {formatHourLabel(hour, timeFormat)}
                </text>
                {idx < hours.length - 1 ? (
                  <line
                    x1={innerX}
                    y1={dividerY}
                    x2={splitX}
                    y2={dividerY}
                    stroke={palette.hairline}
                    strokeWidth={0.55}
                  />
                ) : null}
              </g>
            );
          })}
        </g>

        {/* Right Column Zone 1: Today's Big Goal */}
        <text
          x={rightTextX}
          y={Number((gridTopY + 18).toFixed(2))}
          fill={palette.headingInk}
          fontFamily={palette.headingFont}
          fontSize={11.5}
          fontWeight={700}
          dominantBaseline="alphabetic"
        >
          {displayGoalHeading}
        </text>

        {goalWrappedLines.length > 0 ? (
          <g>
            {goalWrappedLines.map((line, idx) => (
              <text
                key={idx}
                x={rightTextX}
                y={Number((goalInnerStartY + idx * goalLineHeight).toFixed(2))}
                fill={palette.bodyInk}
                fontFamily={palette.bodyFont}
                fontSize={10}
                fontWeight={400}
                dominantBaseline="alphabetic"
              >
                {line}
              </text>
            ))}
          </g>
        ) : null}

        {/* Primary Horizontal Divider below Goal Zone */}
        <line
          x1={splitX}
          y1={goalBottomY}
          x2={innerRightX}
          y2={goalBottomY}
          stroke={palette.primaryRule}
          strokeWidth={1.35}
        />

        {/* Right Column Zone 2: 2x2 Quad Grid (Meals / Productivity / Wellness) */}
        <line
          x1={quadMidX}
          y1={goalBottomY}
          x2={quadMidX}
          y2={quadBottomY}
          stroke={palette.hairline}
          strokeWidth={0.65}
        />
        <line
          x1={splitX}
          y1={quadMidY}
          x2={innerRightX}
          y2={quadMidY}
          stroke={palette.hairline}
          strokeWidth={0.65}
        />

        <text
          x={rightTextX}
          y={Number((goalBottomY + 19).toFixed(2))}
          fill={palette.headingInk}
          fontFamily={palette.headingFont}
          fontSize={11.5}
          fontWeight={700}
          dominantBaseline="alphabetic"
        >
          {displayQuad[0]}
        </text>
        <text
          x={Number((quadMidX + rightPadX).toFixed(2))}
          y={Number((goalBottomY + 19).toFixed(2))}
          fill={palette.headingInk}
          fontFamily={palette.headingFont}
          fontSize={11.5}
          fontWeight={700}
          dominantBaseline="alphabetic"
        >
          {displayQuad[1]}
        </text>
        <text
          x={rightTextX}
          y={Number((quadMidY + 19).toFixed(2))}
          fill={palette.headingInk}
          fontFamily={palette.headingFont}
          fontSize={11.5}
          fontWeight={700}
          dominantBaseline="alphabetic"
        >
          {displayQuad[2]}
        </text>
        <text
          x={Number((quadMidX + rightPadX).toFixed(2))}
          y={Number((quadMidY + 19).toFixed(2))}
          fill={palette.headingInk}
          fontFamily={palette.headingFont}
          fontSize={11.5}
          fontWeight={700}
          dominantBaseline="alphabetic"
        >
          {displayQuad[3]}
        </text>

        {/* Primary Horizontal Divider below 2x2 Quad Zone */}
        <line
          x1={splitX}
          y1={quadBottomY}
          x2={innerRightX}
          y2={quadBottomY}
          stroke={palette.primaryRule}
          strokeWidth={1.35}
        />

        {/* Right Column Zone 3: Lined Notes */}
        <text
          x={rightTextX}
          y={Number(
            (quadBottomY + Math.min(18.5, Math.max(15, rowH * 0.66))).toFixed(2)
          )}
          fill={palette.headingInk}
          fontFamily={palette.headingFont}
          fontSize={11.5}
          fontWeight={700}
          dominantBaseline="alphabetic"
        >
          {displayNotesHeading}
        </text>

        <g>
          {notesLineYs.map((lineY, idx) => (
            <line
              key={idx}
              x1={splitX}
              y1={lineY}
              x2={innerRightX}
              y2={lineY}
              stroke={palette.hairline}
              strokeWidth={0.55}
            />
          ))}
        </g>

        {/* Conditional Centered Footer Watermark (Free Tier + Free Theme ONLY) */}
        {showFreeWatermark ? (
          <text
            x={centerX}
            y={footerBaselineY}
            fill="#999999"
            fontFamily={palette.bodyFont}
            fontSize={7.5}
            fontWeight={400}
            letterSpacing={0.4}
            textAnchor="middle"
            dominantBaseline="alphabetic"
          >
            PrintReadyTool.com
          </text>
        ) : null}
      </svg>
    </div>
  );
}
