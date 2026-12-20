import React, { useState, useRef, useEffect } from "react";
import { ChevronDown, Check } from "lucide-react";
import {
  type AppMode,
  type PriorityLevel,
  PRIORITY_CONFIGS,
  PRIORITY_ORDER,
  getPriorityConfig,
  getPriorityLabel,
} from "../types";

interface PriorityBadgeProps {
  priority?: PriorityLevel | string | null;
  size?: "xs" | "sm" | "md" | "lg";
  interactive?: boolean;
  onSelectPriority?: (newPriority: PriorityLevel) => void;
  className?: string;
  showDropdownArrow?: boolean;
  showFullLabel?: boolean;
  showDot?: boolean;
  appMode?: AppMode;
}

export function PriorityBadge({
  priority,
  size = "sm",
  interactive = false,
  onSelectPriority,
  className = "",
  showDropdownArrow = false,
  showFullLabel = true,
  showDot = false,
  appMode = "cinema",
}: PriorityBadgeProps) {
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const currentConfig = getPriorityConfig(priority);
  const currentLabel = getPriorityLabel(priority, appMode);

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("touchstart", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("touchstart", handleClickOutside);
    };
  }, [isOpen]);

  const sizeClasses = {
    xs: "h-[18px] text-[9.5px] px-2 gap-1 rounded-full leading-none",
    sm: "h-[22px] text-[10.5px] sm:text-[11px] px-2.5 gap-1.5 rounded-full leading-none",
    md: "h-[28px] text-xs px-3 gap-1.5 rounded-full leading-none",
    lg: "h-[34px] text-sm px-3.5 gap-2 rounded-full leading-none",
  };

  const badgeContent = (
    <>
      {showDot && <span className={`w-[5px] h-[5px] rounded-full shrink-0 opacity-85 ${currentConfig.dotBg}`} />}
      <span className="whitespace-nowrap font-medium tracking-[0.005em]">
        {showFullLabel ? currentLabel : currentConfig.shortLabel}
      </span>
      {interactive && showDropdownArrow && <ChevronDown className="w-3 h-3 opacity-65 -mr-0.5" />}
    </>
  );

  if (!interactive || !onSelectPriority) {
    return (
      <span
        className={`inline-flex items-center font-medium select-none ${currentConfig.badgeBg} ${currentConfig.badgeBorder} ${currentConfig.badgeText} ${sizeClasses[size]} ${className}`}
        title={`Priority: ${currentLabel}`}
      >
        {badgeContent}
      </span>
    );
  }

  return (
    <div className="relative inline-block" ref={menuRef}>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setIsOpen(!isOpen);
        }}
        className={`inline-flex items-center font-medium transition-all cursor-pointer select-none active:scale-95 ${currentConfig.badgeBg} ${currentConfig.badgeBorder} ${currentConfig.badgeText} ${currentConfig.hoverBg} ${sizeClasses[size]} ${className}`}
        title="Click to change priority level"
      >
        {badgeContent}
      </button>

      {isOpen && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute left-0 sm:left-auto sm:right-0 top-full mt-1.5 z-[100] w-52 apple-glass-strong border border-[var(--border)] rounded-2xl p-1.5 shadow-[var(--shadow-lg)] animate-in fade-in zoom-in-95 duration-150"
        >
          <div className="px-2.5 py-1 text-[11px] font-medium text-[var(--text-3)]">
            Priority
          </div>

          <div className="space-y-0.5">
            {PRIORITY_ORDER.map((levelKey) => {
              const cfg = PRIORITY_CONFIGS[levelKey];
              const isSelected = (priority || "wanna_see") === levelKey;
              const itemLabel = getPriorityLabel(levelKey, appMode);

              return (
                <button
                  key={levelKey}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectPriority(levelKey);
                    setIsOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-xs transition-colors cursor-pointer text-left ${
                    isSelected
                      ? `${cfg.badgeBg} ${cfg.badgeText} font-semibold ${cfg.badgeBorder}`
                      : "text-[var(--text-2)] hover:bg-[var(--surface2)] hover:text-[var(--text)]"
                  }`}
                >
                  <span className="inline-flex items-center gap-2 leading-tight font-medium">
                    <span className={`w-[5px] h-[5px] rounded-full shrink-0 ${cfg.dotBg}`} />
                    <span>{itemLabel}</span>
                  </span>
                  {isSelected && <Check className="w-3.5 h-3.5 shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
