import React, { useState, useRef, ReactNode } from "react";
import { Check, Trash2, Star } from "lucide-react";

interface SwipeableMovieCardProps {
  id?: string;
  isWatched: boolean;
  disabled?: boolean;
  onSwipeRight?: () => void;
  onSwipeLeft?: () => void;
  children: ReactNode;
  className?: string;
  rightActionLabel?: string;
  leftActionLabel?: string;
}

const SWIPE_THRESHOLD = 70;
const MAX_SWIPE = 110;

export function SwipeableMovieCard({
  id,
  isWatched,
  disabled = false,
  onSwipeRight,
  onSwipeLeft,
  children,
  className = "",
  rightActionLabel,
  leftActionLabel = "Remove",
}: SwipeableMovieCardProps) {
  const [offsetX, setOffsetX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [swipingAction, setSwipingAction] = useState<"left" | "right" | null>(null);

  const startXRef = useRef(0);
  const startYRef = useRef(0);
  const isHorizontalSwipeRef = useRef<boolean | null>(null);
  const currentOffsetRef = useRef(0);
  const containerRef = useRef<HTMLDivElement>(null);

  currentOffsetRef.current = offsetX;

  const defaultRightLabel = isWatched ? "Rate" : "Watched";
  const activeRightLabel = rightActionLabel || defaultRightLabel;

  const handleTouchStart = (e: React.TouchEvent) => {
    if (disabled) return;
    const touch = e.touches[0];
    startXRef.current = touch.clientX;
    startYRef.current = touch.clientY;
    isHorizontalSwipeRef.current = null;
    setIsDragging(true);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (disabled || !isDragging) return;
    const touch = e.touches[0];
    const diffX = touch.clientX - startXRef.current;
    const diffY = touch.clientY - startYRef.current;

    if (isHorizontalSwipeRef.current === null) {
      if (Math.abs(diffX) > 8 || Math.abs(diffY) > 8) {
        isHorizontalSwipeRef.current = Math.abs(diffX) > Math.abs(diffY);
      }
    }

    if (isHorizontalSwipeRef.current) {
      let clamped = diffX;
      if (diffX > MAX_SWIPE) {
        clamped = MAX_SWIPE + (diffX - MAX_SWIPE) * 0.2;
      } else if (diffX < -MAX_SWIPE) {
        clamped = -MAX_SWIPE + (diffX + MAX_SWIPE) * 0.2;
      }

      setOffsetX(clamped);

      if (clamped >= SWIPE_THRESHOLD) {
        setSwipingAction("right");
      } else if (clamped <= -SWIPE_THRESHOLD) {
        setSwipingAction("left");
      } else {
        setSwipingAction(null);
      }
    }
  };

  const handleTouchEnd = () => {
    if (disabled || !isDragging) return;
    setIsDragging(false);

    const finalOffset = currentOffsetRef.current;
    if (finalOffset >= SWIPE_THRESHOLD && onSwipeRight) {
      setOffsetX(80);
      setTimeout(() => {
        setOffsetX(0);
        setSwipingAction(null);
        onSwipeRight();
      }, 150);
    } else if (finalOffset <= -SWIPE_THRESHOLD && onSwipeLeft) {
      setOffsetX(-80);
      setTimeout(() => {
        setOffsetX(0);
        setSwipingAction(null);
        onSwipeLeft();
      }, 150);
    } else {
      setOffsetX(0);
      setSwipingAction(null);
    }

    isHorizontalSwipeRef.current = null;
  };

  const handleTouchCancel = () => {
    setIsDragging(false);
    setOffsetX(0);
    setSwipingAction(null);
    isHorizontalSwipeRef.current = null;
  };

  const isRightSwipe = offsetX > 0;
  const isLeftSwipe = offsetX < 0;
  const progressRatio = Math.min(1, Math.abs(offsetX) / SWIPE_THRESHOLD);

  return (
    <div
      ref={containerRef}
      id={id}
      className={`relative overflow-hidden rounded-2xl select-none ${className}`}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchCancel}
    >
      {/* Background action reveal under card */}
      <div className="absolute inset-0 flex items-center justify-between pointer-events-none rounded-2xl">
        {isRightSwipe && (
          <div
            className="h-full w-full flex items-center pl-4 sm:pl-6 transition-colors duration-150 font-bold"
            style={{
              opacity: Math.max(0.25, progressRatio),
              backgroundColor:
                swipingAction === "right"
                  ? isWatched
                    ? "var(--brand)"
                    : "var(--credit)"
                  : isWatched
                  ? "var(--brand-soft)"
                  : "var(--credit-bg)",
              color:
                swipingAction === "right"
                  ? isWatched
                    ? "var(--brand-fg)"
                    : "#ffffff"
                  : isWatched
                  ? "var(--brand-text)"
                  : "var(--credit)",
            }}
          >
            <div className="flex items-center gap-2">
              {isWatched ? (
                <Star
                  className={`w-5 h-5 transition-transform ${
                    swipingAction === "right" ? "scale-125 fill-current" : ""
                  }`}
                />
              ) : (
                <Check
                  className={`w-5 h-5 stroke-[2.5] transition-transform ${
                    swipingAction === "right" ? "scale-125" : ""
                  }`}
                />
              )}
              <span className="text-xs sm:text-sm tracking-tight font-bold">
                {activeRightLabel}
              </span>
            </div>
          </div>
        )}

        {isLeftSwipe && (
          <div
            className="h-full w-full flex items-center justify-end pr-4 sm:pr-6 transition-colors duration-150 font-bold"
            style={{
              opacity: Math.max(0.25, progressRatio),
              backgroundColor: swipingAction === "left" ? "var(--debit)" : "var(--debit-bg)",
              color: swipingAction === "left" ? "#ffffff" : "var(--debit)",
            }}
          >
            <div className="flex items-center gap-2">
              <span className="text-xs sm:text-sm tracking-tight font-bold">
                {leftActionLabel}
              </span>
              <Trash2
                className={`w-5 h-5 transition-transform ${
                  swipingAction === "left" ? "scale-125" : ""
                }`}
              />
            </div>
          </div>
        )}
      </div>

      {/* Swipeable foreground card content */}
      <div
        className="w-full h-full relative z-10 transition-transform"
        style={{
          transform: `translateX(${offsetX}px)`,
          transition: isDragging ? "none" : "transform 0.22s cubic-bezier(0.2, 0.9, 0.3, 1)",
        }}
      >
        {children}
      </div>
    </div>
  );
}
