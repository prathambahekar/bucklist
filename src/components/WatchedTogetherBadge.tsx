import React, { useState } from "react";

interface WatchedTogetherBadgeProps {
  name?: string | null;
  photo?: string | null;
  showLabel?: boolean;
  size?: "xs" | "sm";
}

export function WatchedTogetherBadge({
  name,
  photo,
  showLabel,
  size = "xs",
}: WatchedTogetherBadgeProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const cleanName = (name || "").trim();
  if (!cleanName) return null;

  const firstName = cleanName.split(" ")[0] || cleanName;
  const initial = firstName.charAt(0).toUpperCase() || "?";
  const hasPhoto = Boolean(photo && !imgFailed);
  const isSm = size === "sm";
  const shouldShowLabel = showLabel ?? isSm;

  const avatar = hasPhoto ? (
    <img
      src={photo || undefined}
      alt={firstName}
      referrerPolicy="no-referrer"
      onError={() => setImgFailed(true)}
      className={`${
        shouldShowLabel ? "w-[18px] h-[18px]" : isSm ? "w-6 h-6" : "w-5 h-5"
      } rounded-full object-cover ring-[1.5px] ring-[var(--brand)]/75 shrink-0`}
    />
  ) : (
    <span
      className={`${
        shouldShowLabel
          ? "w-[18px] h-[18px] text-[9.5px]"
          : isSm
          ? "w-6 h-6 text-[11px]"
          : "w-5 h-5 text-[10px]"
      } rounded-full bg-[var(--brand)] text-[var(--brand-fg)] font-bold inline-flex items-center justify-center shrink-0`}
    >
      {initial}
    </span>
  );

  if (!shouldShowLabel) {
    return (
      <span
        className="inline-flex items-center justify-center shrink-0 leading-none"
        title={`Watched together with ${cleanName}`}
        aria-label={`Watched together with ${cleanName}`}
      >
        {avatar}
      </span>
    );
  }

  return (
    <span
      className="inline-flex items-center gap-1.5 h-[26px] pl-1 pr-2.5 rounded-full bg-[var(--surface2)] ring-1 ring-inset ring-black/[0.06] dark:ring-white/[0.10] text-[var(--text)] text-[12px] font-semibold shrink-0 leading-none"
      title={`Watched together with ${cleanName}`}
      aria-label={`Watched together with ${cleanName}`}
    >
      {avatar}
      <span className="truncate max-w-[130px]">{firstName}</span>
    </span>
  );
}
