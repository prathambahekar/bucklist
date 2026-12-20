import React, { useState, useRef, useEffect } from "react";
import { Tv, Clapperboard, Bookmark, Check, Gamepad2 } from "lucide-react";
import type { AppMode } from "../types";
import { getPlatformAccentTheme } from "./OttBadge";

export type WatchVenueType = "ott" | "theatre" | "other";

interface WatchVenuePopoverProps {
  venue: WatchVenueType;
  platform: string;
  moviePlatforms?: string[];
  onChange: (venue: WatchVenueType, platform: string) => void;
  compact?: boolean;
  appMode?: AppMode;
}

const POPULAR_OTTS = [
  "Netflix",
  "Prime Video",
  "Disney+",
  "JioHotstar",
  "Apple TV+",
  "Max",
  "Hulu",
  "Crunchyroll",
  "SonyLIV",
  "Zee5",
  "Peacock",
  "Paramount+",
  "YouTube",
  "MUBI",
];

const POPULAR_GAMING_PLATFORMS = [
  "PC",
  "Steam",
  "PlayStation 5",
  "Xbox Series X/S",
  "Nintendo Switch",
  "Steam Deck",
  "PlayStation 4",
  "Xbox One",
  "Xbox Game Pass",
  "Epic Games",
  "GOG",
  "PlayStation Plus",
  "iOS / Android",
  "GeForce NOW",
  "Emulation / Retro",
];

export const WatchVenuePopover: React.FC<WatchVenuePopoverProps> = ({
  venue = "ott",
  platform = "",
  moviePlatforms = [],
  onChange,
  compact = false,
  appMode = "cinema",
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [customInput, setCustomInput] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const isGaming = appMode === "gaming";

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen]);

  const handleSelectVenueAndPlatform = (v: WatchVenueType, p: string) => {
    onChange(v, p);
    setIsOpen(false);
  };

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customInput.trim()) return;
    onChange(venue === "other" ? "other" : "ott", customInput.trim());
    setCustomInput("");
    setIsOpen(false);
  };

  const renderButtonContent = () => {
    if (isGaming) {
      const label = platform && platform !== "OTT" && platform !== "Platform" ? platform : "Platform";
      return (
        <>
          <Gamepad2 className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate max-w-[130px] sm:max-w-[160px]">{label}</span>
        </>
      );
    }
    if (venue === "theatre") {
      return (
        <>
          <Clapperboard className="w-3.5 h-3.5 shrink-0" />
          <span>Theatre</span>
        </>
      );
    }
    if (venue === "other") {
      return (
        <>
          <Bookmark className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate max-w-[130px] sm:max-w-[160px]">
            {platform && platform !== "Other" ? platform : "Other"}
          </span>
        </>
      );
    }
    const label = platform && platform !== "OTT" ? platform : "OTT";
    return (
      <>
        <Tv className="w-3.5 h-3.5 shrink-0" />
        <span className="truncate max-w-[130px] sm:max-w-[160px]">{label}</span>
      </>
    );
  };

  const activePlatformTheme =
    platform && platform !== "OTT" && platform !== "Platform"
      ? getPlatformAccentTheme(platform)
      : venue === "theatre"
      ? getPlatformAccentTheme("Theatre")
      : null;

  return (
    <div ref={containerRef} className="relative inline-block text-left">
      <button
        type="button"
        id="watch-venue-picker-button"
        onClick={() => setIsOpen(!isOpen)}
        className={`inline-flex items-center gap-1.5 transition-all cursor-pointer active:scale-95 ${
          compact
            ? "h-[26px] px-2.5 rounded-full text-[10.5px] font-semibold"
            : "h-[32px] px-3.5 rounded-full text-xs font-semibold"
        } ${
          isOpen
            ? "bg-[var(--brand-soft)] text-[var(--brand-text)] ring-1 ring-inset ring-[var(--brand-border)]"
            : activePlatformTheme
            ? `${activePlatformTheme.bg} ${activePlatformTheme.border} ${activePlatformTheme.text}`
            : "bg-[var(--surface2)] text-[var(--text)] ring-1 ring-inset ring-black/[0.06] dark:ring-white/[0.08]"
        }`}
        title={isGaming ? "Select gaming platform" : "Where did you watch this?"}
      >
        {renderButtonContent()}
      </button>

      {isOpen && (
        <div
          id="watch-venue-popover"
          className="absolute right-0 sm:left-1/2 sm:-translate-x-1/2 bottom-full mb-2 z-50 w-72 sm:w-80 apple-glass-strong border rounded-2xl p-3 animate-in fade-in zoom-in-95 duration-150 text-left"
          style={{
            maxWidth: "calc(100vw - 32px)",
            borderColor: "var(--border)",
            boxShadow: "var(--shadow-lg)",
          }}
        >
          {isGaming ? (
            <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
              <div>
                <p
                  className="text-[10px] uppercase font-bold tracking-wider mb-1.5 flex items-center gap-1"
                  style={{ color: "var(--brand-text)" }}
                >
                  <Gamepad2 className="w-3 h-3" />
                  <span>Platform / Storefront</span>
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {POPULAR_GAMING_PLATFORMS.map((p) => {
                    const isSelected = platform.toLowerCase() === p.toLowerCase();
                    const theme = getPlatformAccentTheme(p);
                    return (
                      <button
                        key={p}
                        type="button"
                        onClick={() => handleSelectVenueAndPlatform("ott", p)}
                        className={`h-[27px] px-2.5 rounded-full text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
                          isSelected
                            ? "bg-[var(--brand)] text-[var(--brand-fg)] shadow-xs"
                            : `${theme.bg} ${theme.border} ${theme.text} hover:opacity-90`
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full shrink-0 ${isSelected ? "bg-current" : theme.dot}`}
                        />
                        <span>{p}</span>
                        {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <form onSubmit={handleCustomSubmit} className="pt-1.5 mt-1">
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={customInput}
                    onChange={(e) => setCustomInput(e.target.value)}
                    placeholder="Other gaming platform..."
                    className="flex-1 border rounded-lg px-2.5 py-1 text-xs focus:outline-none"
                    style={{
                      backgroundColor: "var(--surface)",
                      borderColor: "var(--border)",
                      color: "var(--text)",
                    }}
                  />
                  <button
                    type="submit"
                    disabled={!customInput.trim()}
                    className="px-2.5 py-1 rounded-lg disabled:opacity-40 text-xs font-bold transition-colors cursor-pointer"
                    style={{
                      backgroundColor: "var(--brand)",
                      color: "var(--brand-fg)",
                    }}
                  >
                    Set
                  </button>
                </div>
              </form>
            </div>
          ) : (
            <>
              <div
                className="flex items-center gap-1 p-1 rounded-xl border mb-3"
                style={{
                  backgroundColor: "var(--surface2)",
                  borderColor: "var(--hairline)",
                }}
              >
                <button
                  type="button"
                  id="venue-tab-ott"
                  onClick={() => {
                    if (venue !== "ott") {
                      onChange("ott", (moviePlatforms && moviePlatforms[0]) || "Netflix");
                    }
                  }}
                  className="flex-1 flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg text-xs font-semibold transition-all cursor-pointer"
                  style={
                    venue === "ott"
                      ? { backgroundColor: "var(--brand)", color: "var(--brand-fg)" }
                      : { color: "var(--text-2)" }
                  }
                >
                  <Tv className="w-3.5 h-3.5 shrink-0" />
                  <span>OTT</span>
                </button>

                <button
                  type="button"
                  id="venue-tab-theatre"
                  onClick={() => handleSelectVenueAndPlatform("theatre", "Theatre")}
                  className="flex-1 flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg text-xs font-semibold transition-all cursor-pointer"
                  style={
                    venue === "theatre"
                      ? { backgroundColor: "var(--brand)", color: "var(--brand-fg)" }
                      : { color: "var(--text-2)" }
                  }
                >
                  <Clapperboard className="w-3.5 h-3.5 shrink-0" />
                  <span>Theatre</span>
                </button>

                <button
                  type="button"
                  id="venue-tab-other"
                  onClick={() => handleSelectVenueAndPlatform("other", "Other")}
                  className="flex-1 flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg text-xs font-semibold transition-all cursor-pointer"
                  style={
                    venue === "other"
                      ? { backgroundColor: "var(--brand)", color: "var(--brand-fg)" }
                      : { color: "var(--text-2)" }
                  }
                >
                  <Bookmark className="w-3.5 h-3.5 shrink-0" />
                  <span>Other</span>
                </button>
              </div>

              {venue === "ott" && (
                <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
                  {moviePlatforms && moviePlatforms.length > 0 && (
                    <div>
                      <p
                        className="text-[10px] uppercase font-bold tracking-wider mb-1.5"
                        style={{ color: "var(--brand-text)" }}
                      >
                        Available on Title
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {moviePlatforms.map((p) => {
                          const isSelected = venue === "ott" && platform.toLowerCase() === p.toLowerCase();
                          const theme = getPlatformAccentTheme(p);
                          return (
                            <button
                              key={p}
                              type="button"
                              onClick={() => handleSelectVenueAndPlatform("ott", p)}
                              className={`h-[27px] px-2.5 rounded-full text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
                                isSelected
                                  ? "bg-[var(--brand)] text-[var(--brand-fg)] shadow-xs"
                                  : `${theme.bg} ${theme.border} ${theme.text} hover:opacity-90`
                              }`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full shrink-0 ${isSelected ? "bg-current" : theme.dot}`}
                              />
                              <span>{p}</span>
                              {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div>
                    <p
                      className="text-[10px] uppercase font-bold tracking-wider mb-1.5"
                      style={{ color: "var(--text-3)" }}
                    >
                      Streaming Platform
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {POPULAR_OTTS.map((p) => {
                        const isSelected = venue === "ott" && platform.toLowerCase() === p.toLowerCase();
                        const theme = getPlatformAccentTheme(p);
                        return (
                          <button
                            key={p}
                            type="button"
                            onClick={() => handleSelectVenueAndPlatform("ott", p)}
                            className={`h-[27px] px-2.5 rounded-full text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
                              isSelected
                                ? "bg-[var(--brand)] text-[var(--brand-fg)] shadow-xs"
                                : `${theme.bg} ${theme.border} ${theme.text} hover:opacity-90`
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full shrink-0 ${isSelected ? "bg-current" : theme.dot}`}
                            />
                            <span>{p}</span>
                            {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <form onSubmit={handleCustomSubmit} className="pt-1.5 mt-1">
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={customInput}
                        onChange={(e) => setCustomInput(e.target.value)}
                        placeholder="Other OTT name..."
                        className="flex-1 border rounded-lg px-2.5 py-1 text-xs focus:outline-none"
                        style={{
                          backgroundColor: "var(--surface)",
                          borderColor: "var(--border)",
                          color: "var(--text)",
                        }}
                      />
                      <button
                        type="submit"
                        disabled={!customInput.trim()}
                        className="px-2.5 py-1 rounded-lg disabled:opacity-40 text-xs font-bold transition-colors cursor-pointer"
                        style={{
                          backgroundColor: "var(--brand)",
                          color: "var(--brand-fg)",
                        }}
                      >
                        Set
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {venue === "other" && (
                <div className="space-y-2.5 pt-1">
                  <form onSubmit={handleCustomSubmit} className="space-y-2">
                    <p
                      className="text-[10px] uppercase font-bold tracking-wider"
                      style={{ color: "var(--text-3)" }}
                    >
                      Custom Source / Name (Optional)
                    </p>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={customInput}
                        onChange={(e) => setCustomInput(e.target.value)}
                        placeholder="e.g. Blu-ray, DVD, Flight, Web..."
                        className="flex-1 border rounded-lg px-2.5 py-1.5 text-xs focus:outline-none"
                        style={{
                          backgroundColor: "var(--surface)",
                          borderColor: "var(--border)",
                          color: "var(--text)",
                        }}
                      />
                      <button
                        type="submit"
                        disabled={!customInput.trim()}
                        className="px-3 py-1.5 rounded-lg disabled:opacity-40 text-xs font-bold transition-colors cursor-pointer"
                        style={{
                          backgroundColor: "var(--brand)",
                          color: "var(--brand-fg)",
                        }}
                      >
                        Set
                      </button>
                    </div>
                  </form>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
};
