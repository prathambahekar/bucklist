import React, { useMemo, useState, useRef } from "react";
import {
  Download,
  Upload,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  Trash2,
  AlertTriangle,
  Database,
  X,
  Send,
  ChevronRight,
  BarChart3,
  SlidersHorizontal,
  Film,
  Gamepad2,
  Check,
} from "lucide-react";
import {
  downloadBackupToStorage,
  shareBackupToApps,
  validateAndParseBackupJson,
  applyImportedBackup,
  resetAllLocalData,
  getLocalWatchlist,
  getLocalGamesWatchlist,
} from "../lib/storage";
import type { TvProgressMap } from "../lib/storage";
import type { AppTheme } from "../lib/theme";
import type { ImportValidationResult, WatchlistMovie, AppMode } from "../types";
import { StatsView } from "./StatsView";

interface SettingsViewProps {
  watched: WatchlistMovie[];
  movies: WatchlistMovie[];
  tvProgressMap: TvProgressMap;
  onDataUpdated: () => void;
  onNavigateToWatchlist?: () => void;
  theme?: AppTheme;
  onThemeChange?: (theme: AppTheme) => void;
  appMode?: AppMode;
  onChangeAppMode?: (mode: AppMode) => void;
}

const THEME_OPTIONS: { id: AppTheme; label: string }[] = [
  { id: "light", label: "Light" },
  { id: "dark", label: "Dark" },
  { id: "system", label: "System" },
];

export function SettingsView({
  watched,
  movies,
  tvProgressMap,
  onDataUpdated,
  onNavigateToWatchlist,
  theme = "system",
  onThemeChange,
  appMode = "cinema",
  onChangeAppMode,
}: SettingsViewProps) {
  const [activeTab, setActiveTab] = useState<"general" | "stats" | "data">("general");
  const [showResetConfirmModal, setShowResetConfirmModal] = useState(false);
  const [exportNotification, setExportNotification] = useState<string | null>(null);
  const [notification, setNotification] = useState<string | null>(null);
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);
  const [validationResult, setValidationResult] = useState<ImportValidationResult | null>(null);
  const [importMode, setImportMode] = useState<"merge" | "replace">("merge");
  const [isProcessing, setIsProcessing] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const isGaming = appMode === "gaming";

  const librarySummary = useMemo(() => {
    const cinemaCount = getLocalWatchlist().length;
    const gamingCount = getLocalGamesWatchlist().length;
    const episodesLogged = Object.values(tvProgressMap).reduce(
      (sum, entry) => sum + (entry?.watchedEpisodes?.length || 0),
      0
    );
    return {
      cinemaCount,
      gamingCount,
      activePending: movies.length,
      activeDone: watched.length,
      episodesLogged,
    };
  }, [movies.length, watched.length, tvProgressMap, appMode]);

  const handleExportToStorage = async () => {
    const result = await downloadBackupToStorage();
    setExportNotification(result.success ? "Backup saved." : result.error || "Save failed.");
    setTimeout(() => setExportNotification(null), 4000);
  };

  const handleShareToApps = async () => {
    try {
      const result = await shareBackupToApps();
      if (result.success) {
        setExportNotification("Backup shared.");
      } else if (result.error) {
        setExportNotification(result.error);
      }
    } catch {
      setExportNotification("Share unavailable.");
    }
    setTimeout(() => setExportNotification(null), 4000);
  };

  const handleTriggerImport = () => {
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
      fileInputRef.current.click();
    }
  };

  const handleFileChange = (file: File | null) => {
    if (!file) return;
    setSelectedFileName(file.name);
    setNotification(null);

    const reader = new FileReader();
    reader.onload = (e) => {
      const content = e.target?.result as string;
      if (content) {
        setValidationResult(validateAndParseBackupJson(content));
      }
    };
    reader.onerror = () => {
      setValidationResult({
        valid: false,
        error: "Could not read file.",
      });
    };
    reader.readAsText(file);
  };

  const handleExecuteImport = () => {
    if (!validationResult || !validationResult.valid || !validationResult.data) return;

    setIsProcessing(true);
    try {
      const outcome = applyImportedBackup(validationResult.data, importMode);
      onDataUpdated();

      setNotification(
        importMode === "replace"
          ? `Restored ${outcome.totalItems} items.`
          : `Added ${outcome.newItemsAdded}, updated ${outcome.itemsUpdated}.`
      );
      setSelectedFileName(null);
      setValidationResult(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
    } catch (err) {
      setValidationResult({
        valid: false,
        error: (err as Error).message || "Import failed.",
      });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleCancelImport = () => {
    setSelectedFileName(null);
    setValidationResult(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleExecuteReset = () => {
    resetAllLocalData();
    onDataUpdated();
    setShowResetConfirmModal(false);
    setNotification("Data cleared.");
  };

  const renderThemePreview = (id: AppTheme) => {
    const accent = isGaming ? "#30d158" : "#f5c518";
    if (id === "light") {
      return (
        <div
          className="w-full h-14 rounded-xl overflow-hidden flex flex-col justify-between p-2"
          style={{ backgroundColor: "#f2f2f7" }}
        >
          <div className="flex items-center justify-between">
            <div className="w-8 h-1.5 rounded-full" style={{ backgroundColor: "#1c1c1e", opacity: 0.7 }} />
            <div className="w-4 h-1.5 rounded-full" style={{ backgroundColor: accent }} />
          </div>
          <div className="flex gap-1.5">
            <div className="flex-1 h-5 rounded-md" style={{ backgroundColor: "#ffffff" }} />
            <div className="flex-1 h-5 rounded-md" style={{ backgroundColor: "#ffffff" }} />
          </div>
        </div>
      );
    }
    if (id === "dark") {
      return (
        <div
          className="w-full h-14 rounded-xl overflow-hidden flex flex-col justify-between p-2"
          style={{ backgroundColor: "#000000" }}
        >
          <div className="flex items-center justify-between">
            <div className="w-8 h-1.5 rounded-full" style={{ backgroundColor: "#f5f5f7", opacity: 0.8 }} />
            <div className="w-4 h-1.5 rounded-full" style={{ backgroundColor: accent }} />
          </div>
          <div className="flex gap-1.5">
            <div className="flex-1 h-5 rounded-md" style={{ backgroundColor: "#141416" }} />
            <div className="flex-1 h-5 rounded-md" style={{ backgroundColor: "#141416" }} />
          </div>
        </div>
      );
    }
    return (
      <div className="w-full h-14 rounded-xl overflow-hidden grid grid-cols-2">
        <div className="flex flex-col justify-between p-2 pr-1" style={{ backgroundColor: "#f2f2f7" }}>
          <div className="w-5 h-1.5 rounded-full" style={{ backgroundColor: "#1c1c1e", opacity: 0.7 }} />
          <div className="w-full h-5 rounded-md" style={{ backgroundColor: "#ffffff" }} />
        </div>
        <div className="flex flex-col justify-between p-2 pl-1 items-end" style={{ backgroundColor: "#000000" }}>
          <div className="w-4 h-1.5 rounded-full" style={{ backgroundColor: accent }} />
          <div className="w-full h-5 rounded-md" style={{ backgroundColor: "#141416" }} />
        </div>
      </div>
    );
  };

  return (
    <div id="settings-view" className="w-full max-w-5xl mx-auto py-1 sm:py-2 animate-in fade-in duration-200">
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            handleFileChange(e.target.files[0]);
          }
        }}
      />

      {/* Header + Segmented Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5 sm:mb-6">
        <h2
          className="text-2xl sm:text-[28px] font-bold tracking-[-0.03em] leading-tight"
          style={{ color: "var(--text)" }}
        >
          Settings
        </h2>

        <div
          className="grid grid-cols-3 sm:inline-flex items-center gap-1 p-1 rounded-2xl w-full sm:w-auto"
          style={{ backgroundColor: "var(--surface2)" }}
          role="tablist"
          aria-label="Settings sections"
        >
          {(
            [
              { id: "general", label: "General", icon: SlidersHorizontal },
              { id: "stats", label: "Stats", icon: BarChart3 },
              { id: "data", label: "Data", icon: Database },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                id={`settings-tab-${item.id}`}
                onClick={() => setActiveTab(item.id)}
                className="flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-[36px] px-3 sm:px-4 rounded-xl text-xs sm:text-[13px] font-semibold transition-all cursor-pointer whitespace-nowrap"
                style={
                  isActive
                    ? {
                        backgroundColor: "var(--surface)",
                        color: "var(--text)",
                        boxShadow: "var(--shadow-xs)",
                      }
                    : { color: "var(--text-3)" }
                }
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* GENERAL TAB */}
      {activeTab === "general" && (
        <div id="general-settings-tab" className="space-y-4 sm:space-y-5 animate-in fade-in duration-200">
          {/* Library Summary */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              { label: isGaming ? "To Play" : "To Watch", value: librarySummary.activePending },
              { label: isGaming ? "Played" : "Watched", value: librarySummary.activeDone },
              { label: "Cinema", value: librarySummary.cinemaCount },
              { label: "Gaming", value: librarySummary.gamingCount },
            ].map((stat) => (
              <div
                key={stat.label}
                className="rounded-2xl p-4"
                style={{
                  backgroundColor: "var(--surface)",
                  boxShadow: "var(--shadow-xs)",
                }}
              >
                <p className="text-xs font-medium" style={{ color: "var(--text-3)" }}>
                  {stat.label}
                </p>
                <p
                  className="text-2xl font-bold tracking-tight mt-1 tabular-nums"
                  style={{ color: "var(--text)" }}
                >
                  {stat.value}
                </p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5 items-stretch">
            {/* Appearance */}
            {onThemeChange && (
              <section
                className="rounded-3xl p-5 flex flex-col gap-3.5"
                style={{
                  backgroundColor: "var(--surface)",
                  boxShadow: "var(--shadow)",
                }}
              >
                <h3 className="text-[15px] font-semibold tracking-tight" style={{ color: "var(--text)" }}>
                  Appearance
                </h3>

                <div
                  className="grid grid-cols-3 gap-2.5 sm:gap-3"
                  role="radiogroup"
                  aria-label="Appearance"
                >
                  {THEME_OPTIONS.map((opt) => {
                    const isSelected = theme === opt.id;
                    return (
                      <button
                        key={opt.id}
                        id={`settings-theme-${opt.id}`}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        onClick={() => onThemeChange(opt.id)}
                        className="flex flex-col items-start gap-2.5 p-2.5 rounded-2xl transition-all cursor-pointer active:scale-[0.98] text-left min-h-[44px]"
                        style={{
                          backgroundColor: isSelected ? "var(--brand-soft)" : "var(--surface2)",
                          boxShadow: isSelected ? "0 0 0 2px var(--brand)" : "none",
                        }}
                      >
                        {renderThemePreview(opt.id)}
                        <div className="w-full flex items-center justify-between gap-1 px-0.5">
                          <span
                            className="text-xs font-semibold truncate"
                            style={{ color: isSelected ? "var(--brand-text)" : "var(--text)" }}
                          >
                            {opt.label}
                          </span>
                          {isSelected && (
                            <span
                              className="w-4 h-4 rounded-full flex items-center justify-center shrink-0"
                              style={{ backgroundColor: "var(--brand)", color: "var(--brand-fg)" }}
                            >
                              <Check className="w-2.5 h-2.5 stroke-[3]" />
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Mode */}
            {onChangeAppMode && (
              <section
                className="rounded-3xl p-5 flex flex-col gap-3.5"
                style={{
                  backgroundColor: "var(--surface)",
                  boxShadow: "var(--shadow)",
                }}
              >
                <h3 className="text-[15px] font-semibold tracking-tight" style={{ color: "var(--text)" }}>
                  Mode
                </h3>

                <div className="grid grid-cols-2 gap-2.5 flex-1">
                  {(
                    [
                      {
                        id: "cinema" as const,
                        label: "Cinema",
                        count: librarySummary.cinemaCount,
                        icon: Film,
                        accent: "#f5c518",
                      },
                      {
                        id: "gaming" as const,
                        label: "Gaming",
                        count: librarySummary.gamingCount,
                        icon: Gamepad2,
                        accent: "#30d158",
                      },
                    ] as const
                  ).map((mode) => {
                    const Icon = mode.icon;
                    const active = appMode === mode.id;
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        id={`settings-mode-${mode.id}`}
                        onClick={() => onChangeAppMode(mode.id)}
                        className="flex flex-col items-start justify-between gap-3 p-4 rounded-2xl transition-all cursor-pointer active:scale-[0.98] text-left min-h-[88px]"
                        style={{
                          backgroundColor: active ? "var(--brand-soft)" : "var(--surface2)",
                          boxShadow: active ? `0 0 0 2px ${mode.accent}` : "none",
                        }}
                      >
                        <div className="w-full flex items-center justify-between">
                          <div
                            className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                            style={{
                              backgroundColor: active ? mode.accent : "var(--surface)",
                              color: active ? "#0b0b0d" : "var(--text-2)",
                            }}
                          >
                            <Icon className="w-4 h-4" />
                          </div>
                          {active && (
                            <span
                              className="w-4 h-4 rounded-full flex items-center justify-center shrink-0"
                              style={{ backgroundColor: mode.accent, color: "#0b0b0d" }}
                            >
                              <Check className="w-2.5 h-2.5 stroke-[3]" />
                            </span>
                          )}
                        </div>
                        <div className="w-full flex items-baseline justify-between gap-2">
                          <span
                            className="text-sm font-semibold truncate"
                            style={{ color: "var(--text)" }}
                          >
                            {mode.label}
                          </span>
                          <span
                            className="text-xs font-medium tabular-nums"
                            style={{ color: "var(--text-3)" }}
                          >
                            {mode.count}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}
          </div>
        </div>
      )}

      {/* STATS TAB */}
      {activeTab === "stats" && (
        <StatsView
          watched={watched}
          movies={movies}
          tvProgressMap={tvProgressMap}
          onNavigateToWatchlist={onNavigateToWatchlist}
          appMode={appMode}
        />
      )}

      {/* DATA TAB */}
      {activeTab === "data" && (
        <div id="data-settings-tab" className="space-y-4 animate-in fade-in duration-200">
          {(notification || exportNotification) && (
            <div className="bg-emerald-500/12 border border-emerald-600/25 dark:border-emerald-500/30 rounded-2xl p-3.5 flex items-center justify-between gap-2 text-emerald-800 dark:text-emerald-300 text-xs animate-in fade-in slide-in-from-top-2 duration-200">
              <div className="flex items-center gap-2.5 min-w-0">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span className="font-medium leading-snug">{notification || exportNotification}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setNotification(null);
                  setExportNotification(null);
                }}
                className="min-w-[36px] min-h-[36px] rounded-xl flex items-center justify-center hover:bg-emerald-500/10 cursor-pointer shrink-0"
                aria-label="Dismiss"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5 items-stretch">
            {/* Backup */}
            <section
              className="rounded-3xl p-5 space-y-3.5"
              style={{
                backgroundColor: "var(--surface)",
                boxShadow: "var(--shadow)",
              }}
            >
              <h3 className="text-[15px] font-semibold tracking-tight" style={{ color: "var(--text)" }}>
                Backup
              </h3>

              <div className="space-y-2.5">
                <button
                  id="settings-card-export-btn"
                  type="button"
                  onClick={handleExportToStorage}
                  className="w-full flex items-center justify-between p-3.5 rounded-2xl transition-all cursor-pointer active:scale-[0.99] text-left min-h-[58px]"
                  style={{ backgroundColor: "var(--surface2)" }}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                      style={{ backgroundColor: "var(--brand-soft)", color: "var(--brand-text)" }}
                    >
                      <Download className="w-4 h-4" />
                    </div>
                    <span className="text-sm font-semibold truncate" style={{ color: "var(--text)" }}>
                      Download Backup
                    </span>
                  </div>
                  <ChevronRight className="w-4 h-4 shrink-0 ml-2" style={{ color: "var(--text-3)" }} />
                </button>

                <button
                  id="share-to-apps-option-btn"
                  type="button"
                  onClick={handleShareToApps}
                  className="w-full flex items-center justify-between p-3.5 rounded-2xl transition-all cursor-pointer active:scale-[0.99] text-left min-h-[58px]"
                  style={{ backgroundColor: "var(--surface2)" }}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                      <Send className="w-4 h-4" />
                    </div>
                    <span className="text-sm font-semibold truncate" style={{ color: "var(--text)" }}>
                      Share Backup
                    </span>
                  </div>
                  <ChevronRight className="w-4 h-4 shrink-0 ml-2" style={{ color: "var(--text-3)" }} />
                </button>

                <button
                  id="settings-card-import-btn"
                  type="button"
                  onClick={handleTriggerImport}
                  className="w-full flex items-center justify-between p-3.5 rounded-2xl transition-all cursor-pointer active:scale-[0.99] text-left min-h-[58px]"
                  style={{ backgroundColor: "var(--surface2)" }}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-sky-500/12 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                      <Upload className="w-4 h-4" />
                    </div>
                    <span className="text-sm font-semibold truncate" style={{ color: "var(--text)" }}>
                      Import Backup
                    </span>
                  </div>
                  <ChevronRight className="w-4 h-4 shrink-0 ml-2" style={{ color: "var(--text-3)" }} />
                </button>
              </div>

              {validationResult && !validationResult.valid && (
                <div className="bg-red-500/10 border border-red-500/25 rounded-2xl p-3 flex items-center justify-between gap-2 text-red-700 dark:text-red-300 text-xs animate-in fade-in">
                  <div className="flex items-center gap-2 min-w-0">
                    <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
                    <span className="leading-snug">{validationResult.error}</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleCancelImport}
                    className="p-2 rounded-lg hover:bg-red-500/10 cursor-pointer shrink-0"
                    aria-label="Clear error"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {validationResult && validationResult.valid && validationResult.summary && (
                <div
                  className="rounded-2xl p-4 space-y-3 animate-in fade-in slide-in-from-top-2"
                  style={{ backgroundColor: "var(--bg)" }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="text-xs font-semibold flex items-center gap-1.5"
                      style={{ color: "var(--text)" }}
                    >
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span className="tabular-nums">
                        {validationResult.summary.totalItems} items
                      </span>
                    </span>
                    <span
                      className="text-[11px] truncate max-w-[140px]"
                      style={{ color: "var(--text-3)" }}
                    >
                      {selectedFileName}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl" style={{ backgroundColor: "var(--surface2)" }}>
                    {(
                      [
                        { id: "merge", label: "Merge" },
                        { id: "replace", label: "Replace" },
                      ] as const
                    ).map((mode) => {
                      const active = importMode === mode.id;
                      return (
                        <button
                          key={mode.id}
                          type="button"
                          onClick={() => setImportMode(mode.id)}
                          className="min-h-[38px] rounded-lg text-xs font-semibold transition-all cursor-pointer"
                          style={
                            active
                              ? {
                                  backgroundColor: "var(--surface)",
                                  color: mode.id === "replace" ? "#ff3b30" : "var(--text)",
                                  boxShadow: "var(--shadow-xs)",
                                }
                              : { color: "var(--text-3)" }
                          }
                        >
                          {mode.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isProcessing}
                      onClick={handleExecuteImport}
                      className="flex-1 min-h-[42px] px-4 rounded-xl bg-[var(--brand)] hover:bg-[var(--brand-hover)] text-[var(--brand-fg)] font-semibold text-xs transition-all cursor-pointer active:scale-[0.98] disabled:opacity-50"
                    >
                      {isProcessing ? (
                        <span className="flex items-center justify-center gap-1.5">
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          <span>Importing...</span>
                        </span>
                      ) : (
                        <span>Import</span>
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={isProcessing}
                      onClick={handleCancelImport}
                      className="min-h-[42px] px-4 rounded-xl font-medium text-xs transition-colors cursor-pointer"
                      style={{
                        backgroundColor: "var(--surface2)",
                        color: "var(--text)",
                      }}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </section>

            {/* Storage */}
            <section
              className="rounded-3xl p-5 flex flex-col justify-between gap-4"
              style={{
                backgroundColor: "var(--surface)",
                boxShadow: "var(--shadow)",
              }}
            >
              <div className="space-y-3.5">
                <h3 className="text-[15px] font-semibold tracking-tight" style={{ color: "var(--text)" }}>
                  Storage
                </h3>

                <div className="space-y-2">
                  {[
                    { label: "Cinema", value: librarySummary.cinemaCount },
                    { label: "Gaming", value: librarySummary.gamingCount },
                    { label: "Episodes", value: librarySummary.episodesLogged },
                  ].map((row) => (
                    <div
                      key={row.label}
                      className="flex items-center justify-between px-3.5 py-3 rounded-2xl text-xs sm:text-sm"
                      style={{ backgroundColor: "var(--surface2)" }}
                    >
                      <span style={{ color: "var(--text-2)" }}>{row.label}</span>
                      <span className="font-semibold tabular-nums" style={{ color: "var(--text)" }}>
                        {row.value}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <button
                id="settings-reset-all-row-btn"
                type="button"
                onClick={() => setShowResetConfirmModal(true)}
                className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-2xl bg-red-500/10 hover:bg-red-500/18 text-red-700 dark:text-red-300 font-semibold text-xs sm:text-sm transition-colors cursor-pointer active:scale-[0.99]"
              >
                <Trash2 className="w-4 h-4 shrink-0" />
                <span>Reset Data</span>
              </button>
            </section>
          </div>
        </div>
      )}

      {/* Reset Confirmation Modal */}
      {showResetConfirmModal && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/50 backdrop-blur-sm animate-in fade-in duration-150"
          onClick={() => setShowResetConfirmModal(false)}
        >
          <div
            className="border-t sm:border rounded-t-[28px] sm:rounded-3xl max-w-sm w-full p-5 sm:p-6 space-y-4 apple-glass-strong animate-in slide-in-from-bottom sm:zoom-in-95 duration-200 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
            style={{
              borderColor: "var(--border)",
              boxShadow: "var(--shadow-lg)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="w-10 h-1 rounded-full mx-auto -mt-1 sm:hidden"
              style={{ backgroundColor: "var(--surface3)" }}
            />
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-red-500/12 flex items-center justify-center text-red-600 dark:text-red-400 shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-bold" style={{ color: "var(--text)" }}>
                  Reset all data?
                </h3>
                <p className="text-xs leading-relaxed" style={{ color: "var(--text-3)" }}>
                  Clears all saved items and progress from this device.
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
              <button
                id="modal-confirm-reset-btn"
                type="button"
                onClick={handleExecuteReset}
                className="flex-1 min-h-[44px] py-2.5 px-4 rounded-xl bg-red-600 hover:bg-red-500 text-white font-semibold text-xs sm:text-sm transition-all cursor-pointer active:scale-[0.98]"
              >
                Reset
              </button>
              <button
                type="button"
                onClick={() => setShowResetConfirmModal(false)}
                className="min-h-[44px] py-2.5 px-4 rounded-xl font-medium text-xs sm:text-sm transition-all cursor-pointer"
                style={{
                  backgroundColor: "var(--surface2)",
                  color: "var(--text)",
                }}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
