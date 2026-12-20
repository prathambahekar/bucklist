import React, { useRef } from "react";
import { Calendar as CalendarIcon, ChevronDown } from "lucide-react";
import type { AppMode } from "../types";

interface DatePickerPopoverProps {
  value: string;
  onChange: (val: string) => void;
  maxDate?: string;
  compact?: boolean;
  appMode?: AppMode;
  verb?: string;
}

function getTodayString(): string {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getYesterdayString(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function formatHumanDate(value: string | null | undefined, options?: { short?: boolean }): string {
  if (!value) return "";
  const clean = value.split("T")[0];
  const todayStr = getTodayString();
  const yesterdayStr = getYesterdayString();
  if (clean === todayStr) return "Today";
  if (clean === yesterdayStr) return "Yesterday";
  try {
    const parts = clean.split("-").map(Number);
    if (parts.length === 3 && !isNaN(parts[0]) && !isNaN(parts[1]) && !isNaN(parts[2])) {
      const dt = new Date(parts[0], parts[1] - 1, parts[2]);
      const sameYear = dt.getFullYear() === new Date().getFullYear();
      return dt.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        ...(sameYear && options?.short !== false ? {} : { year: "numeric" }),
      });
    }
  } catch {
    // Fallback
  }
  return clean;
}

export const DatePickerPopover: React.FC<DatePickerPopoverProps> = ({
  value,
  onChange,
  maxDate = getTodayString(),
  compact = false,
  appMode = "cinema",
  verb,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const actionVerb = verb || (appMode === "gaming" ? "Played" : "Watched");

  const todayStr = getTodayString();
  const yesterdayStr = getYesterdayString();
  const currentDateValue = value || todayStr;

  const openPicker = () => {
    if (inputRef.current) {
      if (typeof inputRef.current.showPicker === "function") {
        try {
          inputRef.current.showPicker();
          return;
        } catch {
          // fallback to click
        }
      }
      try {
        inputRef.current.click();
      } catch {
        inputRef.current.focus();
      }
    }
  };

  const getDisplayLabel = () => {
    if (!value || value === todayStr) {
      return compact ? "Today" : `${actionVerb} Today`;
    }
    if (value === yesterdayStr) {
      return compact ? "Yesterday" : `${actionVerb} Yesterday`;
    }
    const formatted = formatHumanDate(value, { short: compact });
    return compact ? formatted : `${actionVerb} ${formatted}`;
  };

  const isCustomDate = Boolean(value && value !== todayStr && value !== yesterdayStr);

  if (compact) {
    return (
      <div
        className="relative inline-flex items-center gap-1.5 h-[28px] pl-2 pr-2.5 rounded-full text-[11px] font-semibold transition-all cursor-pointer group select-none active:scale-95 bg-[var(--surface2)] hover:bg-[var(--surface3)] ring-1 ring-inset ring-black/[0.06] dark:ring-white/[0.09] text-[var(--text)]"
        title="Change date"
        onClick={openPicker}
      >
        <span
          className="inline-flex items-center justify-center w-4 h-4 rounded-full shrink-0"
          style={{ backgroundColor: "var(--brand-soft)" }}
        >
          <CalendarIcon
            className="w-2.5 h-2.5 shrink-0"
            style={{ color: "var(--brand-text)" }}
          />
        </span>
        <span className="pointer-events-none tabular-nums whitespace-nowrap">{getDisplayLabel()}</span>
        <ChevronDown
          className="w-2.5 h-2.5 pointer-events-none opacity-60"
          style={{ color: "var(--text-3)" }}
        />

        <input
          ref={inputRef}
          type="date"
          value={currentDateValue}
          max={maxDate}
          onChange={(e) => {
            if (e.target.value) {
              onChange(e.target.value);
            }
          }}
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
          aria-label="Pick date"
          title="Click to select date"
        />
      </div>
    );
  }

  return (
    <div className="flex items-center gap-1.5 flex-wrap justify-center">
      <button
        type="button"
        onClick={() => onChange(todayStr)}
        className={`h-[32px] px-3.5 rounded-full text-xs font-semibold transition-all cursor-pointer active:scale-95 ${
          value === todayStr
            ? "bg-[var(--brand)] text-[var(--brand-fg)] shadow-[0_2px_10px_var(--brand-shadow)]"
            : "bg-[var(--surface2)] hover:bg-[var(--surface3)] text-[var(--text-2)] ring-1 ring-inset ring-black/[0.06] dark:ring-white/[0.08]"
        }`}
        title="Mark as Today"
      >
        Today
      </button>

      <button
        type="button"
        onClick={() => onChange(yesterdayStr)}
        className={`h-[32px] px-3.5 rounded-full text-xs font-semibold transition-all cursor-pointer active:scale-95 ${
          value === yesterdayStr
            ? "bg-[var(--brand)] text-[var(--brand-fg)] shadow-[0_2px_10px_var(--brand-shadow)]"
            : "bg-[var(--surface2)] hover:bg-[var(--surface3)] text-[var(--text-2)] ring-1 ring-inset ring-black/[0.06] dark:ring-white/[0.08]"
        }`}
        title="Mark as Yesterday"
      >
        Yesterday
      </button>

      <div
        onClick={openPicker}
        className={`relative inline-flex items-center gap-1.5 h-[32px] px-3.5 rounded-full text-xs font-semibold transition-all cursor-pointer group select-none active:scale-95 ${
          isCustomDate
            ? "bg-[var(--brand-soft)] text-[var(--brand-text)] ring-1 ring-inset ring-[var(--brand-border)]"
            : "bg-[var(--surface2)] hover:bg-[var(--surface3)] text-[var(--text-2)] ring-1 ring-inset ring-black/[0.06] dark:ring-white/[0.08]"
        }`}
        title="Pick a date"
      >
        <CalendarIcon
          className="w-3.5 h-3.5 shrink-0 pointer-events-none"
          style={{ color: isCustomDate ? "var(--brand-text)" : "var(--text-3)" }}
        />
        <span className="pointer-events-none tabular-nums">
          {isCustomDate ? formatHumanDate(value) : "Pick Date"}
        </span>
        <ChevronDown
          className="w-3 h-3 pointer-events-none opacity-65"
          style={{ color: isCustomDate ? "var(--brand-text)" : "var(--text-3)" }}
        />

        <input
          ref={inputRef}
          type="date"
          value={currentDateValue}
          max={maxDate}
          onChange={(e) => {
            if (e.target.value) {
              onChange(e.target.value);
            }
          }}
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
          aria-label="Pick date"
          title="Pick a date"
        />
      </div>
    </div>
  );
};
