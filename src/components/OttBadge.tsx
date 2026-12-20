import React from "react";

export interface OttBadgeProps {
  platform: string;
  size?: "xs" | "sm" | "md" | "lg";
  showLabel?: boolean;
  className?: string;
}

export function getPlatformAccentTheme(name: string): {
  bg: string;
  border: string;
  text: string;
  dot: string;
  glow: string;
} {
  const lower = (name || "").toLowerCase().trim();

  if (lower.includes("netflix") || lower.includes("youtube")) {
    return {
      bg: "bg-red-500/[0.13] dark:bg-red-500/[0.20]",
      border: "ring-1 ring-inset ring-red-500/25 dark:ring-red-400/30",
      text: "text-red-700 dark:text-red-200",
      dot: "bg-red-500 dark:bg-red-400",
      glow: "",
    };
  }
  if (lower.includes("prime") || lower.includes("amazon")) {
    return {
      bg: "bg-sky-500/[0.13] dark:bg-sky-500/[0.20]",
      border: "ring-1 ring-inset ring-sky-500/25 dark:ring-sky-400/30",
      text: "text-sky-700 dark:text-sky-200",
      dot: "bg-sky-500 dark:bg-sky-400",
      glow: "",
    };
  }
  if (lower.includes("jio") || lower.includes("hotstar") || lower.includes("disney") || lower.includes("flight") || lower.includes("fest")) {
    return {
      bg: "bg-indigo-500/[0.13] dark:bg-indigo-500/[0.22]",
      border: "ring-1 ring-inset ring-indigo-500/25 dark:ring-indigo-400/32",
      text: "text-indigo-700 dark:text-indigo-200",
      dot: "bg-indigo-500 dark:bg-indigo-400",
      glow: "",
    };
  }
  if (lower.includes("hbo") || lower.includes("max") || lower.includes("gog")) {
    return {
      bg: "bg-purple-500/[0.13] dark:bg-purple-500/[0.22]",
      border: "ring-1 ring-inset ring-purple-500/25 dark:ring-purple-400/32",
      text: "text-purple-700 dark:text-purple-200",
      dot: "bg-purple-500 dark:bg-purple-400",
      glow: "",
    };
  }
  if (lower.includes("apple")) {
    return {
      bg: "bg-slate-500/[0.12] dark:bg-white/[0.14]",
      border: "ring-1 ring-inset ring-slate-500/22 dark:ring-white/[0.22]",
      text: "text-slate-800 dark:text-white",
      dot: "bg-slate-600 dark:bg-white",
      glow: "",
    };
  }
  if (lower.includes("hulu") || lower.includes("xbox") || lower.includes("game pass") || lower.includes("geforce")) {
    return {
      bg: "bg-emerald-500/[0.14] dark:bg-emerald-500/[0.20]",
      border: "ring-1 ring-inset ring-emerald-600/25 dark:ring-emerald-400/30",
      text: "text-emerald-800 dark:text-emerald-200",
      dot: "bg-emerald-500 dark:bg-emerald-400",
      glow: "",
    };
  }
  if (
    lower.includes("sony") ||
    lower.includes("liv") ||
    lower.includes("theatre") ||
    lower.includes("theater") ||
    lower.includes("cinema") ||
    lower.includes("imax") ||
    lower.includes("4dx") ||
    lower.includes("dolby")
  ) {
    return {
      bg: "bg-amber-500/[0.15] dark:bg-amber-500/[0.20]",
      border: "ring-1 ring-inset ring-amber-600/26 dark:ring-amber-400/30",
      text: "text-amber-800 dark:text-amber-200",
      dot: "bg-amber-500 dark:bg-amber-400",
      glow: "",
    };
  }
  if (lower.includes("zee")) {
    return {
      bg: "bg-fuchsia-500/[0.13] dark:bg-fuchsia-500/[0.20]",
      border: "ring-1 ring-inset ring-fuchsia-500/25 dark:ring-fuchsia-400/30",
      text: "text-fuchsia-700 dark:text-fuchsia-200",
      dot: "bg-fuchsia-500 dark:bg-fuchsia-400",
      glow: "",
    };
  }
  if (lower.includes("crunchyroll") || lower.includes("retro") || lower.includes("emulat")) {
    return {
      bg: "bg-orange-500/[0.14] dark:bg-orange-500/[0.21]",
      border: "ring-1 ring-inset ring-orange-500/25 dark:ring-orange-400/32",
      text: "text-orange-700 dark:text-orange-200",
      dot: "bg-orange-500 dark:bg-orange-400",
      glow: "",
    };
  }
  if (
    lower.includes("paramount") ||
    lower.includes("playstation") ||
    lower.includes("ps5") ||
    lower.includes("ps4") ||
    lower.includes("ps plus")
  ) {
    return {
      bg: "bg-blue-500/[0.13] dark:bg-blue-500/[0.22]",
      border: "ring-1 ring-inset ring-blue-500/25 dark:ring-blue-400/32",
      text: "text-blue-700 dark:text-blue-200",
      dot: "bg-blue-500 dark:bg-blue-400",
      glow: "",
    };
  }
  if (lower.includes("steam") || lower.includes("mubi")) {
    return {
      bg: "bg-cyan-500/[0.13] dark:bg-cyan-500/[0.20]",
      border: "ring-1 ring-inset ring-cyan-600/25 dark:ring-cyan-400/30",
      text: "text-cyan-800 dark:text-cyan-200",
      dot: "bg-cyan-500 dark:bg-cyan-400",
      glow: "",
    };
  }
  if (lower.includes("peacock") || lower.includes("android") || lower.includes("ios") || lower.includes("mobile")) {
    return {
      bg: "bg-teal-500/[0.13] dark:bg-teal-500/[0.20]",
      border: "ring-1 ring-inset ring-teal-600/25 dark:ring-teal-400/30",
      text: "text-teal-800 dark:text-teal-200",
      dot: "bg-teal-500 dark:bg-teal-400",
      glow: "",
    };
  }
  if (lower.includes("nintendo") || lower.includes("switch") || lower.includes("wii")) {
    return {
      bg: "bg-rose-500/[0.13] dark:bg-rose-500/[0.20]",
      border: "ring-1 ring-inset ring-rose-500/25 dark:ring-rose-400/30",
      text: "text-rose-700 dark:text-rose-200",
      dot: "bg-rose-500 dark:bg-rose-400",
      glow: "",
    };
  }
  if (lower.includes("blu-ray") || lower.includes("bluray") || lower.includes("dvd") || lower.includes("disc") || lower.includes("epic")) {
    return {
      bg: "bg-violet-500/[0.13] dark:bg-violet-500/[0.22]",
      border: "ring-1 ring-inset ring-violet-500/25 dark:ring-violet-400/32",
      text: "text-violet-700 dark:text-violet-200",
      dot: "bg-violet-500 dark:bg-violet-400",
      glow: "",
    };
  }
  if (lower === "pc" || lower.includes("windows") || lower.includes("mac") || lower.includes("linux")) {
    return {
      bg: "bg-slate-500/[0.12] dark:bg-slate-400/[0.18]",
      border: "ring-1 ring-inset ring-slate-500/22 dark:ring-slate-300/26",
      text: "text-slate-700 dark:text-slate-200",
      dot: "bg-slate-500 dark:bg-slate-300",
      glow: "",
    };
  }

  return {
    bg: "bg-indigo-500/[0.08] dark:bg-indigo-400/[0.14]",
    border: "ring-1 ring-inset ring-indigo-500/16 dark:ring-indigo-400/22",
    text: "text-indigo-800 dark:text-indigo-200",
    dot: "bg-indigo-500 dark:bg-indigo-400",
    glow: "",
  };
}

export function OttIcon(_props: { platform: string; className?: string }) {
  return null;
}

export function OttBadge({ platform, size = "sm", className = "" }: OttBadgeProps) {
  const theme = getPlatformAccentTheme(platform);

  const sizeClasses = {
    xs: "h-[19px] px-2 text-[9.5px] gap-1 font-semibold tracking-[0.005em]",
    sm: "h-[23px] px-2.5 text-[10.5px] sm:text-[11px] gap-1.5 font-semibold tracking-[0.005em]",
    md: "h-[27px] px-3 text-xs gap-1.5 font-semibold",
    lg: "h-[31px] px-3.5 text-xs sm:text-[13px] gap-2 font-semibold",
  }[size];

  const dotSizes = {
    xs: "w-[5px] h-[5px]",
    sm: "w-[5.5px] h-[5.5px]",
    md: "w-1.5 h-1.5",
    lg: "w-1.5 h-1.5",
  }[size];

  return (
    <span
      className={`inline-flex items-center rounded-full leading-none transition-colors duration-150 select-none whitespace-nowrap ${theme.bg} ${theme.border} ${theme.text} ${sizeClasses} ${className}`}
      title={platform}
    >
      <span className={`${dotSizes} rounded-full shrink-0 ${theme.dot}`} />
      <span className="truncate">{platform}</span>
    </span>
  );
}
