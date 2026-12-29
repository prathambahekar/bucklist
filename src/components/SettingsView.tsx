import React, { useState, useRef, useEffect } from "react";
import {
  Download,
  Upload,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  Trash2,
  AlertTriangle,
  X,
  Check,
  Cloud,
  CloudDownload,
  CloudUpload,
  Loader2,
  ChevronRight,
  LogOut,
  Activity,
} from "lucide-react";
import {
  downloadBackupToStorage,
  validateAndParseBackupJson,
  applyImportedBackup,
  resetAllLocalData,
} from "../lib/storage";
import {
  checkApiConnection,
  getApiConnectionMode,
  setApiConnectionMode,
  getCustomApiBaseUrl,
  setCustomApiBaseUrl,
  type ApiCheckReport,
  type ApiConnectionMode,
} from "../lib/api";
import type { AppTheme } from "../lib/theme";
import type { User } from "../lib/firebase";
import type { SyncStatus } from "../lib/firebaseSync";
import type { ImportValidationResult } from "../types";

interface SettingsViewProps {
  onDataUpdated: () => void;
  theme?: AppTheme;
  onThemeChange?: (theme: AppTheme) => void;
  user?: User | null;
  authReady?: boolean;
  syncStatus?: SyncStatus;
  lastSyncedAt?: Date | null;
  onSignIn?: () => Promise<void>;
  onSignOut?: () => Promise<void>;
  onPullCloud?: () => Promise<void>;
  onPushCloud?: () => Promise<void>;
}

const THEME_OPTIONS: { id: AppTheme; label: string }[] = [
  { id: "light", label: "Light" },
  { id: "dark", label: "Dark" },
  { id: "system", label: "Automatic" },
];

function formatSyncTime(dt: Date | null | undefined): string {
  if (!dt) return "";
  return dt.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });
}

function getInitials(user: User | null | undefined): string {
  const source = user?.displayName || user?.email || "";
  if (!source) return "";
  const parts = source.split(/[\s.@_-]+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return source.slice(0, 2).toUpperCase();
}

export function SettingsView({
  onDataUpdated,
  theme = "system",
  onThemeChange,
  user = null,
  authReady = true,
  syncStatus = "idle",
  lastSyncedAt = null,
  onSignIn,
  onSignOut,
  onPullCloud,
  onPushCloud,
}: SettingsViewProps) {
  const [showResetConfirmModal, setShowResetConfirmModal] = useState(false);
  const [notification, setNotification] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);
  const [validationResult, setValidationResult] = useState<ImportValidationResult | null>(null);
  const [importMode, setImportMode] = useState<"merge" | "replace">("merge");
  const [isProcessing, setIsProcessing] = useState(false);
  const [cloudBusy, setCloudBusy] = useState<"signin" | "signout" | "pull" | "push" | null>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [apiChecking, setApiChecking] = useState(false);
  const [apiReport, setApiReport] = useState<ApiCheckReport | null>(null);
  const [apiMode, setApiMode] = useState<ApiConnectionMode>(() => getApiConnectionMode());
  const [customApiInput, setCustomApiInput] = useState<string>(() => getCustomApiBaseUrl());
  const [savedCustomApiUrl, setSavedCustomApiUrl] = useState<string>(() => getCustomApiBaseUrl());
  const [customApiError, setCustomApiError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setAvatarFailed(false);
  }, [user?.photoURL]);

  const showToast = (text: string, type: "ok" | "err" = "ok") => {
    setNotification({ type, text });
    setTimeout(() => setNotification((prev) => (prev?.text === text ? null : prev)), 3500);
  };

  const handleSignInClick = async () => {
    if (!onSignIn) return;
    setCloudBusy("signin");
    try {
      await onSignIn();
      showToast("Signed in and synced.");
    } catch (err: any) {
      showToast(err?.message || "Sign-in cancelled.", "err");
    } finally {
      setCloudBusy(null);
    }
  };

  const handleSignOutClick = async () => {
    if (!onSignOut) return;
    setCloudBusy("signout");
    try {
      await onSignOut();
      showToast("Signed out.");
    } catch {
      showToast("Sign-out failed.", "err");
    } finally {
      setCloudBusy(null);
    }
  };

  const handlePullClick = async () => {
    if (!onPullCloud) return;
    if (!user) {
      await handleSignInClick();
      return;
    }
    setCloudBusy("pull");
    try {
      await onPullCloud();
      showToast("Pulled from cloud.");
    } catch {
      showToast("Pull failed.", "err");
    } finally {
      setCloudBusy(null);
    }
  };

  const handlePushClick = async () => {
    if (!onPushCloud) return;
    if (!user) {
      await handleSignInClick();
      return;
    }
    setCloudBusy("push");
    try {
      await onPushCloud();
      showToast("Pushed to cloud.");
    } catch {
      showToast("Push failed.", "err");
    } finally {
      setCloudBusy(null);
    }
  };

  const handleExportToStorage = async () => {
    const result = await downloadBackupToStorage();
    showToast(result.success ? "Backup exported." : result.error || "Export failed.", result.success ? "ok" : "err");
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
      showToast(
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
    showToast("Local data cleared.");
  };

  const handleCheckApi = async () => {
    if (apiChecking) return;
    setApiChecking(true);
    try {
      const report = await checkApiConnection();
      setApiReport(report);
    } catch (err) {
      setApiReport({
        overall: "error",
        summary: "Could not complete the connection check.",
        checkedAt: new Date().toLocaleTimeString("en-US", {
          hour: "numeric",
          minute: "2-digit",
          second: "2-digit",
        }),
        online: typeof navigator === "undefined" ? true : navigator.onLine,
        items: [
          {
            id: "tmdb-direct",
            label: "API Check",
            ok: false,
            latencyMs: 0,
            error: err instanceof Error ? err.message : "Unexpected error occurred.",
          },
        ],
      });
    } finally {
      setApiChecking(false);
    }
  };

  const handleApiModeChange = (nextMode: ApiConnectionMode) => {
    setApiMode(nextMode);
    setApiConnectionMode(nextMode);
    setCustomApiError(null);
    if (nextMode !== "custom") {
      showToast(
        nextMode === "auto"
          ? "Using automatic routing."
          : nextMode === "proxy"
          ? "Using server proxy."
          : "Using direct TMDB."
      );
    }
  };

  const handleSaveCustomApi = () => {
    const res = setCustomApiBaseUrl(customApiInput);
    if (!res.valid) {
      setCustomApiError(res.error || "Invalid endpoint URL.");
      return;
    }
    setCustomApiError(null);
    const normalized = res.normalized || "";
    setCustomApiInput(normalized);
    setSavedCustomApiUrl(normalized);
    if (normalized) {
      setApiMode("custom");
      setApiConnectionMode("custom");
      showToast("Custom API endpoint saved.");
    } else {
      setApiMode("auto");
      setApiConnectionMode("auto");
      showToast("Custom API endpoint cleared.");
    }
  };

  const handleResetCustomApi = () => {
    setCustomApiBaseUrl("");
    setCustomApiInput("");
    setSavedCustomApiUrl("");
    setCustomApiError(null);
    setApiMode("auto");
    setApiConnectionMode("auto");
    showToast("Reset to automatic connection.");
  };

  const renderThemeMiniature = (id: AppTheme) => {
    const accent = "#f5c518";

    if (id === "light") {
      return (
        <div
          className="w-full aspect-[4/5] max-w-[92px] mx-auto rounded-[16px] overflow-hidden p-2 flex flex-col justify-between ring-1 ring-inset ring-black/10 transition-transform duration-200 group-hover:scale-[1.02]"
          style={{ backgroundColor: "#f2f2f7" }}
        >
          <div className="flex items-center justify-between pt-0.5 px-0.5">
            <div className="w-5 h-1 rounded-full bg-[#1c1c1e]/40" />
            <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: accent }} />
          </div>
          <div className="space-y-1.5">
            <div className="h-5 rounded-[6px] bg-white shadow-[0_1px_2px_rgba(0,0,0,0.06)] flex items-center px-1.5 gap-1">
              <div className="w-2.5 h-2.5 rounded-[3px]" style={{ backgroundColor: accent, opacity: 0.9 }} />
              <div className="flex-1 h-1 rounded-full bg-[#1c1c1e]/20" />
            </div>
            <div className="h-5 rounded-[6px] bg-white shadow-[0_1px_2px_rgba(0,0,0,0.06)] flex items-center px-1.5 gap-1">
              <div className="w-2.5 h-2.5 rounded-[3px] bg-[#007aff]/25" />
              <div className="flex-1 h-1 rounded-full bg-[#1c1c1e]/15" />
            </div>
            <div className="h-2.5 w-3/5 mx-auto rounded-full bg-[#1c1c1e]/12 mt-1" />
          </div>
        </div>
      );
    }

    if (id === "dark") {
      return (
        <div
          className="w-full aspect-[4/5] max-w-[92px] mx-auto rounded-[16px] overflow-hidden p-2 flex flex-col justify-between ring-1 ring-inset ring-white/12 transition-transform duration-200 group-hover:scale-[1.02]"
          style={{ backgroundColor: "#000000" }}
        >
          <div className="flex items-center justify-between pt-0.5 px-0.5">
            <div className="w-5 h-1 rounded-full bg-white/45" />
            <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: accent }} />
          </div>
          <div className="space-y-1.5">
            <div className="h-5 rounded-[6px] bg-[#1c1c1e] ring-1 ring-inset ring-white/8 flex items-center px-1.5 gap-1">
              <div className="w-2.5 h-2.5 rounded-[3px]" style={{ backgroundColor: accent, opacity: 0.95 }} />
              <div className="flex-1 h-1 rounded-full bg-white/28" />
            </div>
            <div className="h-5 rounded-[6px] bg-[#1c1c1e] ring-1 ring-inset ring-white/8 flex items-center px-1.5 gap-1">
              <div className="w-2.5 h-2.5 rounded-[3px] bg-[#0a84ff]/45" />
              <div className="flex-1 h-1 rounded-full bg-white/20" />
            </div>
            <div className="h-2.5 w-3/5 mx-auto rounded-full bg-white/18 mt-1" />
          </div>
        </div>
      );
    }

    return (
      <div className="w-full aspect-[4/5] max-w-[92px] mx-auto rounded-[16px] overflow-hidden grid grid-cols-2 ring-1 ring-inset ring-black/10 dark:ring-white/12 transition-transform duration-200 group-hover:scale-[1.02]">
        <div className="p-2 pr-0 flex flex-col justify-between overflow-hidden" style={{ backgroundColor: "#f2f2f7" }}>
          <div className="w-5 h-1 rounded-full bg-[#1c1c1e]/40 mt-0.5 ml-0.5" />
          <div className="space-y-1.5">
            <div className="h-5 rounded-l-[6px] bg-white shadow-[0_1px_2px_rgba(0,0,0,0.06)] flex items-center pl-1.5 gap-1">
              <div className="w-2.5 h-2.5 rounded-[3px] shrink-0" style={{ backgroundColor: accent }} />
              <div className="flex-1 h-1 rounded-l-full bg-[#1c1c1e]/20" />
            </div>
            <div className="h-5 rounded-l-[6px] bg-white shadow-[0_1px_2px_rgba(0,0,0,0.06)] flex items-center pl-1.5 gap-1">
              <div className="w-2.5 h-2.5 rounded-[3px] shrink-0 bg-[#007aff]/25" />
              <div className="flex-1 h-1 rounded-l-full bg-[#1c1c1e]/15" />
            </div>
            <div className="h-2.5 w-full rounded-l-full bg-[#1c1c1e]/12 mt-1 ml-2" />
          </div>
        </div>
        <div className="p-2 pl-0 flex flex-col justify-between overflow-hidden" style={{ backgroundColor: "#000000" }}>
          <div className="flex justify-end pr-0.5 mt-0.5">
            <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: accent }} />
          </div>
          <div className="space-y-1.5">
            <div className="h-5 rounded-r-[6px] bg-[#1c1c1e] flex items-center pr-1.5">
              <div className="w-full h-1 rounded-r-full bg-white/28" />
            </div>
            <div className="h-5 rounded-r-[6px] bg-[#1c1c1e] flex items-center pr-1.5">
              <div className="w-full h-1 rounded-r-full bg-white/20" />
            </div>
            <div className="h-2.5 w-3/4 rounded-r-full bg-white/18 mt-1" />
          </div>
        </div>
      </div>
    );
  };

  const syncStatusColor =
    syncStatus === "error" || syncStatus === "offline"
      ? "text-rose-600 dark:text-rose-400"
      : "text-[var(--text-3)]";

  const statusLabel = !authReady
    ? "Connecting to cloud…"
    : !user
    ? "Sign in to sync across devices"
    : syncStatus === "syncing"
    ? "Syncing…"
    : syncStatus === "error"
    ? "Sync error — try again"
    : syncStatus === "offline"
    ? "Offline"
    : lastSyncedAt
    ? `Synced · ${formatSyncTime(lastSyncedAt)}`
    : "Cloud backup active";

  const initials = getInitials(user);

  return (
    <div id="settings-view" className="w-full max-w-3xl mx-auto py-1 sm:py-2 animate-in fade-in duration-200 pb-24">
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

      {/* Apple Large Title Header */}
      <div className="mb-7 px-0.5">
        <h2 className="text-[30px] sm:text-[34px] font-bold tracking-[-0.035em] leading-[1.1] text-[var(--text)]">
          Settings
        </h2>
      </div>

      <div id="general-settings-tab" className="space-y-7 animate-in fade-in duration-200">
          {/* Inline Feedback Toast */}
          {notification && (
            <div
              role="status"
              className={`rounded-[18px] px-4 py-3 flex items-center justify-between gap-3 text-[13px] animate-in fade-in slide-in-from-top-2 duration-200 ${
                notification.type === "err"
                  ? "bg-rose-500/12 text-rose-700 dark:text-rose-300"
                  : "bg-emerald-500/12 text-emerald-800 dark:text-emerald-300"
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                {notification.type === "err" ? (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                )}
                <span className="font-medium leading-snug">{notification.text}</span>
              </div>
              <button
                type="button"
                onClick={() => setNotification(null)}
                className="w-7 h-7 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer shrink-0 transition-colors"
                aria-label="Dismiss"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* ACCOUNT & CLOUD GROUP (Apple ID style top card + inset rows) */}
          <section aria-labelledby="settings-account-heading" className="space-y-2">
            <h3
              id="settings-account-heading"
              className="text-[13px] font-medium text-[var(--text-3)] px-4"
            >
              Account
            </h3>
            <div className="brand-ambient-card rounded-[22px] overflow-hidden">
              {/* Profile / Sign-in row */}
              <div className="px-4 sm:px-5 py-4 flex items-center justify-between gap-3.5">
                <div className="flex items-center gap-3.5 min-w-0">
                  {user?.photoURL && !avatarFailed ? (
                    <img
                      src={user.photoURL}
                      alt={user.displayName || user.email || "Account avatar"}
                      referrerPolicy="no-referrer"
                      onError={() => setAvatarFailed(true)}
                      className="w-[52px] h-[52px] rounded-full object-cover shrink-0 shadow-[var(--shadow-xs)]"
                    />
                  ) : (
                    <div
                      className="w-[52px] h-[52px] rounded-full flex items-center justify-center shrink-0 font-bold text-[17px] tracking-tight"
                      style={{
                        backgroundColor: user ? "var(--brand)" : "var(--brand-soft)",
                        color: user ? "var(--brand-fg)" : "var(--brand-text)",
                      }}
                    >
                      {user && initials ? initials : <Cloud className="w-6 h-6" />}
                    </div>
                  )}

                  <div className="min-w-0">
                    <p className="text-[17px] font-semibold tracking-[-0.02em] text-[var(--text)] truncate leading-snug">
                      {!authReady
                        ? "Connecting…"
                        : user
                        ? user.displayName || user.email || "Account"
                        : "Cloud Sync"}
                    </p>
                    {user?.displayName && user?.email && (
                      <p className="text-[13px] text-[var(--text-2)] truncate leading-snug">
                        {user.email}
                      </p>
                    )}
                    <p className={`text-[12px] mt-0.5 flex items-center gap-1.5 truncate ${syncStatusColor}`}>
                      {syncStatus === "syncing" && (
                        <Loader2 className="w-3 h-3 animate-spin shrink-0 text-[var(--brand-text)]" />
                      )}
                      <span className="truncate tabular-nums">{statusLabel}</span>
                    </p>
                  </div>
                </div>

                {!user && (
                  <button
                    id="settings-sign-in-btn"
                    type="button"
                    disabled={!authReady || cloudBusy !== null}
                    onClick={handleSignInClick}
                    className="inline-flex items-center gap-2 min-h-[38px] px-4 rounded-full text-[13px] font-semibold transition-all cursor-pointer active:scale-95 shrink-0 disabled:opacity-50 whitespace-nowrap shadow-[0_3px_12px_var(--brand-shadow)]"
                    style={{
                      backgroundColor: "var(--brand)",
                      color: "var(--brand-fg)",
                    }}
                  >
                    {cloudBusy === "signin" ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                        <path
                          fill="currentColor"
                          d="M21.8 10.2h-9.8v3.9h5.6c-.2 1.3-1 2.4-2.1 3.1v2.6h3.4c2-1.8 3.1-4.5 3.1-7.6 0-.7-.1-1.3-.2-2z"
                        />
                        <path
                          fill="currentColor"
                          d="M12 22c2.8 0 5.2-.9 6.9-2.5l-3.4-2.6c-.9.6-2.1 1-3.5 1-2.7 0-5-1.8-5.8-4.3H2.7v2.7C4.4 19.7 7.9 22 12 22z"
                        />
                        <path
                          fill="currentColor"
                          d="M6.2 13.6c-.2-.6-.3-1.1-.3-1.6s.1-1.1.3-1.6V7.7H2.7C2.1 9 1.8 10.5 1.8 12s.3 3 .9 4.3l3.5-2.7z"
                        />
                        <path
                          fill="currentColor"
                          d="M12 6.1c1.5 0 2.9.5 4 1.6l3-3C17.2 3 14.8 2 12 2 7.9 2 4.4 4.3 2.7 7.7l3.5 2.7C7 7.9 9.3 6.1 12 6.1z"
                        />
                      </svg>
                    )}
                    <span>{cloudBusy === "signin" ? "Connecting…" : "Sign in"}</span>
                  </button>
                )}
              </div>

              {/* Hairline divider */}
              <div className="h-[0.5px] bg-[var(--hairline)] mx-4 sm:mx-5" />

              {/* Inset Sync Action Rows */}
              <div className="divide-y divide-[var(--hairline)]">
                <button
                  id="settings-cloud-pull-btn"
                  type="button"
                  disabled={cloudBusy !== null || !authReady}
                  onClick={handlePullClick}
                  className="w-full min-h-[54px] px-4 sm:px-5 py-2.5 flex items-center justify-between gap-3 text-left transition-colors hover:bg-black/[0.03] dark:hover:bg-white/[0.04] active:bg-black/[0.06] dark:active:bg-white/[0.07] cursor-pointer disabled:opacity-50"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <span
                      className="w-8 h-8 rounded-[9px] flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor: "var(--brand-soft)",
                        color: "var(--brand-text)",
                      }}
                    >
                      {cloudBusy === "pull" ? (
                        <Loader2 className="w-[17px] h-[17px] animate-spin" />
                      ) : (
                        <CloudDownload className="w-[17px] h-[17px]" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <span className="block text-[15px] font-medium text-[var(--text)] leading-tight">
                        Pull from Cloud
                      </span>
                      <span className="block text-[12px] text-[var(--text-3)] mt-0.5 leading-tight truncate">
                        Fetch latest saved library
                      </span>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[var(--text-3)]/70 shrink-0" />
                </button>

                <button
                  id="settings-cloud-push-btn"
                  type="button"
                  disabled={cloudBusy !== null || !authReady}
                  onClick={handlePushClick}
                  className="w-full min-h-[54px] px-4 sm:px-5 py-2.5 flex items-center justify-between gap-3 text-left transition-colors hover:bg-black/[0.03] dark:hover:bg-white/[0.04] active:bg-black/[0.06] dark:active:bg-white/[0.07] cursor-pointer disabled:opacity-50"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <span
                      className="w-8 h-8 rounded-[9px] flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor: "var(--brand-soft)",
                        color: "var(--brand-text)",
                      }}
                    >
                      {cloudBusy === "push" ? (
                        <Loader2 className="w-[17px] h-[17px] animate-spin" />
                      ) : (
                        <CloudUpload className="w-[17px] h-[17px]" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <span className="block text-[15px] font-medium text-[var(--text)] leading-tight">
                        Push to Cloud
                      </span>
                      <span className="block text-[12px] text-[var(--text-3)] mt-0.5 leading-tight truncate">
                        Upload local changes now
                      </span>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[var(--text-3)]/70 shrink-0" />
                </button>

                {user && (
                  <button
                    id="settings-sign-out-btn"
                    type="button"
                    disabled={cloudBusy !== null}
                    onClick={handleSignOutClick}
                    className="w-full min-h-[50px] px-4 sm:px-5 py-2.5 flex items-center justify-between gap-3 text-left transition-colors hover:bg-black/[0.03] dark:hover:bg-white/[0.04] active:bg-black/[0.06] dark:active:bg-white/[0.07] cursor-pointer disabled:opacity-50"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <span className="w-8 h-8 rounded-[9px] flex items-center justify-center shrink-0 bg-black/[0.06] dark:bg-white/[0.08] text-[var(--text-2)]">
                        {cloudBusy === "signout" ? (
                          <Loader2 className="w-[16px] h-[16px] animate-spin" />
                        ) : (
                          <LogOut className="w-[16px] h-[16px]" />
                        )}
                      </span>
                      <span className="text-[15px] font-medium text-[var(--text)] leading-tight">
                        {cloudBusy === "signout" ? "Signing out…" : "Sign out"}
                      </span>
                    </div>
                  </button>
                )}
              </div>
            </div>
          </section>

          {/* APPEARANCE GROUP (iOS Display & Brightness miniature style) */}
          {onThemeChange && (
            <section aria-labelledby="settings-appearance-heading" className="space-y-2">
              <h3
                id="settings-appearance-heading"
                className="text-[13px] font-medium text-[var(--text-3)] px-4"
              >
                Appearance
              </h3>
              <div className="apple-inset-group rounded-[22px] px-4 sm:px-6 py-5">
                <div
                  className="grid grid-cols-3 gap-4 sm:gap-6 max-w-md mx-auto"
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
                        className="group flex flex-col items-center gap-2.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 rounded-2xl py-1 transition-opacity active:scale-[0.97]"
                      >
                        <div
                          className={`w-full max-w-[96px] p-[2px] rounded-[18px] transition-all duration-200 ${
                            isSelected ? "ring-2 ring-[var(--brand)] ring-offset-2 ring-offset-[var(--surface)]" : ""
                          }`}
                        >
                          {renderThemeMiniature(opt.id)}
                        </div>
                        <span
                          className={`text-[13px] transition-colors ${
                            isSelected ? "font-semibold text-[var(--text)]" : "font-medium text-[var(--text-3)] group-hover:text-[var(--text-2)]"
                          }`}
                        >
                          {opt.label}
                        </span>
                        <span
                          aria-hidden="true"
                          className="w-[22px] h-[22px] rounded-full flex items-center justify-center transition-all duration-200"
                          style={
                            isSelected
                              ? {
                                  backgroundColor: "var(--brand)",
                                  color: "var(--brand-fg)",
                                }
                              : {
                                  boxShadow: "inset 0 0 0 1.5px var(--border2)",
                                }
                          }
                        >
                          {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
              <p className="text-[12px] text-[var(--text-3)] px-4 leading-relaxed">
                Automatic follows your device appearance preference.
              </p>
            </section>
          )}

          {/* DATA & BACKUP GROUP (Apple Inset Grouped Rows) */}
          <section aria-labelledby="settings-data-heading" className="space-y-2">
            <h3
              id="settings-data-heading"
              className="text-[13px] font-medium text-[var(--text-3)] px-4"
            >
              Data
            </h3>

            <div className="apple-inset-group rounded-[22px] overflow-hidden">
              <button
                id="settings-import-btn"
                type="button"
                onClick={handleTriggerImport}
                className="w-full min-h-[56px] px-4 sm:px-5 py-2.5 flex items-center justify-between gap-3 text-left transition-colors hover:bg-black/[0.025] dark:hover:bg-white/[0.04] active:bg-black/[0.05] dark:active:bg-white/[0.07] cursor-pointer"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <span className="w-8 h-8 rounded-[9px] flex items-center justify-center shrink-0 bg-[#007aff]/14 text-[#007aff] dark:bg-[#0a84ff]/20 dark:text-[#0a84ff]">
                    <Upload className="w-[16px] h-[16px]" />
                  </span>
                  <div className="min-w-0">
                    <span className="block text-[15px] font-medium text-[var(--text)] leading-tight">
                      Import Backup
                    </span>
                    <span className="block text-[12px] text-[var(--text-3)] mt-0.5 leading-tight truncate">
                      Restore or merge from a JSON file
                    </span>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-[var(--text-3)]/70 shrink-0" />
              </button>

              <div className="h-[0.5px] bg-[var(--hairline)] ml-[60px] sm:ml-[64px]" />

              <button
                id="settings-export-btn"
                type="button"
                onClick={handleExportToStorage}
                className="w-full min-h-[56px] px-4 sm:px-5 py-2.5 flex items-center justify-between gap-3 text-left transition-colors hover:bg-black/[0.025] dark:hover:bg-white/[0.04] active:bg-black/[0.05] dark:active:bg-white/[0.07] cursor-pointer"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <span className="w-8 h-8 rounded-[9px] flex items-center justify-center shrink-0 bg-[#34c759]/14 text-[#248a3d] dark:bg-[#30d158]/20 dark:text-[#30d158]">
                    <Download className="w-[16px] h-[16px]" />
                  </span>
                  <div className="min-w-0">
                    <span className="block text-[15px] font-medium text-[var(--text)] leading-tight">
                      Export Backup
                    </span>
                    <span className="block text-[12px] text-[var(--text-3)] mt-0.5 leading-tight truncate">
                      Download a local JSON snapshot
                    </span>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-[var(--text-3)]/70 shrink-0" />
              </button>
            </div>

            {/* Inline Import Validation Error */}
            {validationResult && !validationResult.valid && (
              <div className="bg-rose-500/12 rounded-[18px] px-4 py-3 flex items-center justify-between gap-2 text-[13px] text-rose-700 dark:text-rose-300">
                <div className="flex items-center gap-2 min-w-0">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span className="truncate">{validationResult.error || "Invalid backup file."}</span>
                </div>
                <button
                  type="button"
                  onClick={handleCancelImport}
                  className="w-7 h-7 rounded-full flex items-center justify-center hover:bg-rose-500/15 cursor-pointer shrink-0"
                  aria-label="Cancel import"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Inline Import Preview Panel */}
            {validationResult && validationResult.valid && validationResult.summary && (
              <div className="apple-inset-group rounded-[22px] p-4 sm:p-5 space-y-4">
                <div className="flex items-center justify-between gap-3 text-[13px]">
                  <span className="font-semibold text-[var(--text)] truncate">
                    {selectedFileName}
                  </span>
                  <span className="text-[var(--text-3)] tabular-nums shrink-0">
                    {validationResult.summary.totalItems} items
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-1 p-1 rounded-full bg-[var(--surface2)]">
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
                        className={`min-h-[36px] rounded-full text-[13px] font-semibold transition-all cursor-pointer ${
                          active
                            ? mode.id === "replace"
                              ? "bg-[var(--surface)] text-[#d70015] dark:text-[#ff453a] shadow-[var(--shadow-xs)]"
                              : "bg-[var(--surface)] text-[var(--text)] shadow-[var(--shadow-xs)]"
                            : "text-[var(--text-3)] hover:text-[var(--text)]"
                        }`}
                      >
                        {mode.label}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    disabled={isProcessing}
                    onClick={handleExecuteImport}
                    className="flex-1 min-h-[42px] px-4 rounded-full bg-[var(--brand)] hover:bg-[var(--brand-hover)] text-[var(--brand-fg)] font-semibold text-[13px] transition-all cursor-pointer active:scale-[0.98] disabled:opacity-50"
                  >
                    {isProcessing ? (
                      <span className="flex items-center justify-center gap-1.5">
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        <span>Importing…</span>
                      </span>
                    ) : (
                      <span>{importMode === "replace" ? "Replace Library" : "Merge Backup"}</span>
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={isProcessing}
                    onClick={handleCancelImport}
                    className="min-h-[42px] px-5 rounded-full bg-[var(--surface2)] text-[var(--text)] font-medium text-[13px] transition-all cursor-pointer active:scale-[0.98]"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* CONNECTION / API STATUS GROUP */}
          <section aria-labelledby="settings-api-heading" className="space-y-2">
            <h3
              id="settings-api-heading"
              className="text-[13px] font-medium text-[var(--text-3)] px-4"
            >
              Connection
            </h3>

            <div className="apple-inset-group rounded-[22px] overflow-hidden">
              <div className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3.5 min-w-0">
                  <span
                    className={`w-8 h-8 rounded-[9px] flex items-center justify-center shrink-0 ${
                      !apiReport
                        ? "bg-[#5856d6]/14 text-[#5856d6] dark:bg-[#5e5ce6]/20 dark:text-[#7d7aff]"
                        : apiReport.overall === "ok"
                        ? "bg-[#34c759]/14 text-[#248a3d] dark:bg-[#30d158]/20 dark:text-[#30d158]"
                        : apiReport.overall === "partial"
                        ? "bg-amber-500/15 text-amber-700 dark:text-amber-400"
                        : "bg-[#ff3b30]/12 text-[#d70015] dark:bg-[#ff453a]/18 dark:text-[#ff453a]"
                    }`}
                  >
                    {apiChecking ? (
                      <Loader2 className="w-[16px] h-[16px] animate-spin" />
                    ) : apiReport?.overall === "ok" ? (
                      <CheckCircle2 className="w-[16px] h-[16px]" />
                    ) : apiReport?.overall === "partial" ? (
                      <AlertTriangle className="w-[16px] h-[16px]" />
                    ) : apiReport?.overall === "error" ? (
                      <AlertCircle className="w-[16px] h-[16px]" />
                    ) : (
                      <Activity className="w-[16px] h-[16px]" />
                    )}
                  </span>
                  <div className="min-w-0">
                    <span className="block text-[15px] font-medium text-[var(--text)] leading-tight">
                      API Status
                    </span>
                    <span
                      className={`block text-[12px] mt-0.5 leading-snug ${
                        !apiReport
                          ? "text-[var(--text-3)]"
                          : apiReport.overall === "ok"
                          ? "text-emerald-700 dark:text-emerald-400"
                          : apiReport.overall === "partial"
                          ? "text-amber-700 dark:text-amber-400"
                          : "text-rose-600 dark:text-rose-400"
                      }`}
                    >
                      {apiChecking
                        ? "Testing TMDB and proxy…"
                        : apiReport
                        ? apiReport.summary
                        : "Check if TMDB data and posters are loading"}
                    </span>
                  </div>
                </div>

                <button
                  id="settings-check-api-btn"
                  type="button"
                  disabled={apiChecking}
                  onClick={handleCheckApi}
                  className="inline-flex items-center gap-1.5 min-h-[34px] px-3.5 rounded-full bg-[var(--surface2)] hover:bg-[var(--surface3)] text-[var(--text)] text-[13px] font-semibold transition-all cursor-pointer active:scale-95 shrink-0 disabled:opacity-50 whitespace-nowrap"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${apiChecking ? "animate-spin" : ""}`} />
                  <span>{apiChecking ? "Checking…" : apiReport ? "Re-check" : "Check"}</span>
                </button>
              </div>

              {apiReport && (
                <>
                  <div className="h-[0.5px] bg-[var(--hairline)] mx-4 sm:mx-5" />
                  <div className="divide-y divide-[var(--hairline)]">
                    {apiReport.items.map((item) => (
                      <div key={item.id} className="px-4 sm:px-5 py-3 flex items-start justify-between gap-3">
                        <div className="flex items-start gap-2.5 min-w-0">
                          {item.ok ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                          ) : (
                            <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                          )}
                          <div className="min-w-0">
                            <p className="text-[13px] font-medium text-[var(--text)] leading-tight">
                              {item.label}
                            </p>
                            {item.error && (
                              <p className="text-[12px] text-rose-600 dark:text-rose-400 mt-1 leading-snug break-words">
                                {item.error}
                              </p>
                            )}
                          </div>
                        </div>
                        <span className="text-[12px] tabular-nums text-[var(--text-3)] shrink-0 mt-0.5">
                          {item.ok
                            ? `${item.latencyMs} ms`
                            : item.statusCode
                            ? `HTTP ${item.statusCode}`
                            : "Failed"}
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="h-[0.5px] bg-[var(--hairline)] mx-4 sm:mx-5" />
                  <div className="px-4 sm:px-5 py-2.5 flex items-center justify-between text-[11px] text-[var(--text-3)] tabular-nums">
                    <span>Network: {apiReport.online ? "Online" : "Offline"}</span>
                    <span>Checked {apiReport.checkedAt}</span>
                  </div>
                </>
              )}

              {/* Connection Routing Mode */}
              <div className="h-[0.5px] bg-[var(--hairline)] mx-4 sm:mx-5" />
              <div className="px-4 sm:px-5 py-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13px] font-medium text-[var(--text)]">
                    Routing Mode
                  </span>
                  <span className="text-[11px] text-[var(--text-3)]">
                    {apiMode === "auto"
                      ? "Proxy first, direct fallback"
                      : apiMode === "proxy"
                      ? "Always use server proxy"
                      : apiMode === "direct"
                      ? "Always call TMDB directly"
                      : "Use custom endpoint"}
                  </span>
                </div>
                <div
                  className="grid grid-cols-4 gap-1 p-1 rounded-full bg-[var(--surface2)]"
                  role="radiogroup"
                  aria-label="API Routing Mode"
                >
                  {(
                    [
                      { id: "auto", label: "Auto" },
                      { id: "proxy", label: "Proxy" },
                      { id: "direct", label: "Direct" },
                      { id: "custom", label: "Custom" },
                    ] as const
                  ).map((opt) => {
                    const active = apiMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        id={`settings-api-mode-${opt.id}`}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => handleApiModeChange(opt.id)}
                        className={`min-h-[32px] rounded-full text-[12px] font-semibold transition-all cursor-pointer ${
                          active
                            ? "bg-[var(--surface)] text-[var(--text)] shadow-[var(--shadow-xs)]"
                            : "text-[var(--text-3)] hover:text-[var(--text)]"
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>

                {apiMode === "custom" && (
                  <div className="pt-1 space-y-2.5">
                    <label
                      htmlFor="settings-custom-api-url"
                      className="block text-[12px] font-medium text-[var(--text-2)]"
                    >
                      Custom API Proxy URL
                    </label>
                    <input
                      id="settings-custom-api-url"
                      type="url"
                      inputMode="url"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      placeholder="https://your-proxy.example.com/api/tmdb"
                      value={customApiInput}
                      onChange={(e) => {
                        setCustomApiInput(e.target.value);
                        if (customApiError) setCustomApiError(null);
                      }}
                      className="w-full min-h-[42px] px-3.5 rounded-[14px] bg-[var(--surface2)] border border-[var(--border)] text-[13px] text-[var(--text)] placeholder:text-[var(--text-3)] focus:outline-none focus:ring-2 focus:ring-[var(--brand)]"
                    />
                    {customApiError && (
                      <p className="text-[12px] text-rose-600 dark:text-rose-400 leading-snug">
                        {customApiError}
                      </p>
                    )}
                    <div className="flex items-center gap-2">
                      <button
                        id="settings-save-custom-api-btn"
                        type="button"
                        onClick={handleSaveCustomApi}
                        className="flex-1 min-h-[38px] px-4 rounded-full text-[13px] font-semibold transition-all cursor-pointer active:scale-[0.98]"
                        style={{
                          backgroundColor: "var(--brand)",
                          color: "var(--brand-fg)",
                        }}
                      >
                        Save Endpoint
                      </button>
                      {(savedCustomApiUrl || customApiInput) && (
                        <button
                          id="settings-reset-custom-api-btn"
                          type="button"
                          onClick={handleResetCustomApi}
                          className="min-h-[38px] px-4 rounded-full bg-[var(--surface2)] hover:bg-[var(--surface3)] text-[var(--text)] text-[13px] font-medium transition-all cursor-pointer active:scale-[0.98]"
                        >
                          Reset
                        </button>
                      )}
                    </div>
                    <p className="text-[11px] text-[var(--text-3)] leading-relaxed">
                      Enter a TMDB-compatible HTTPS proxy base URL (saved only on this device). Do not include API keys or query strings.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* DESTRUCTIVE GROUP (Separated iOS Settings pattern) */}
          <section className="space-y-2 pt-1">
            <div className="apple-inset-group rounded-[22px] overflow-hidden">
              <button
                id="settings-reset-all-row-btn"
                type="button"
                onClick={() => setShowResetConfirmModal(true)}
                className="w-full min-h-[52px] px-4 sm:px-5 py-2.5 flex items-center justify-between gap-3 text-left transition-colors hover:bg-rose-500/[0.06] active:bg-rose-500/[0.11] cursor-pointer"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <span className="w-8 h-8 rounded-[9px] flex items-center justify-center shrink-0 bg-[#ff3b30]/12 text-[#d70015] dark:bg-[#ff453a]/18 dark:text-[#ff453a]">
                    <Trash2 className="w-[16px] h-[16px]" />
                  </span>
                  <span className="text-[15px] font-medium text-[#d70015] dark:text-[#ff453a] leading-tight">
                    Clear Local Data
                  </span>
                </div>
              </button>
            </div>
          </section>
      </div>

      {/* Apple-Style Reset Confirmation Sheet */}
      {showResetConfirmModal && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/45 dark:bg-black/75 backdrop-blur-md animate-in fade-in duration-150"
          onClick={() => setShowResetConfirmModal(false)}
        >
          <div
            className="apple-sheet border-t sm:border border-[var(--border)] rounded-t-[30px] sm:rounded-[28px] max-w-sm w-full p-5 sm:p-6 space-y-5 animate-in slide-in-from-bottom sm:zoom-in-95 duration-200 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 rounded-full mx-auto -mt-1 bg-[var(--surface3)] sm:hidden" />

            <div className="flex flex-col items-center text-center space-y-2.5 pt-1">
              <div className="w-12 h-12 rounded-2xl bg-[#ff3b30]/12 dark:bg-[#ff453a]/18 flex items-center justify-center text-[#d70015] dark:text-[#ff453a]">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h3 className="text-[17px] font-bold tracking-[-0.02em] text-[var(--text)]">
                  Clear local data?
                </h3>
                <p className="text-[13px] leading-relaxed text-[var(--text-3)] max-w-[260px] mx-auto">
                  This removes all saved items and progress from this device.
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <button
                id="modal-confirm-reset-btn"
                type="button"
                onClick={handleExecuteReset}
                className="w-full min-h-[46px] px-4 rounded-full bg-[#ff3b30] hover:bg-[#e03329] dark:bg-[#ff453a] dark:hover:bg-[#ff5a50] text-white font-semibold text-[15px] transition-all cursor-pointer active:scale-[0.98]"
              >
                Clear Data
              </button>
              <button
                type="button"
                onClick={() => setShowResetConfirmModal(false)}
                className="w-full min-h-[46px] px-4 rounded-full bg-[var(--surface2)] text-[var(--text)] font-medium text-[15px] transition-all cursor-pointer active:scale-[0.98]"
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
