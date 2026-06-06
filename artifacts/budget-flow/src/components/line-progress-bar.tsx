import { cn } from "@/lib/utils";

interface LineProgressBarProps {
  planned: number;
  actual: number;
  className?: string;
  height?: string;
}

export function lineProgressState(planned: number, actual: number) {
  // Unbudgeted spend (planned = 0 but actual > 0) → always over
  if (planned <= 0 && actual > 0) return { state: "over" as const, progress: 100 };
  if (planned <= 0) return { state: "zero" as const, progress: 0 };
  if (actual === 0) return { state: "zero" as const, progress: 0 };
  const progress = (actual / planned) * 100;
  if (actual > planned) return { state: "over" as const, progress };
  if (progress >= 80) return { state: "warning" as const, progress };
  return { state: "ok" as const, progress };
}

export function LineProgressBar({ planned, actual, className, height = "h-1" }: LineProgressBarProps) {
  const { state, progress } = lineProgressState(planned, actual);

  const fillWidth = state === "zero" ? "0%" : `${Math.min(progress, 100)}%`;

  const fillColor =
    state === "over"
      ? "bg-red-500"
      : state === "warning"
      ? "bg-amber-400"
      : "bg-emerald-500";

  return (
    <div className={cn("relative w-full overflow-hidden", height, className)} style={{ backgroundColor: "var(--progress-track)" }}>
      {state !== "zero" && (
        <div
          className={cn("h-full transition-all duration-300", fillColor)}
          style={{ width: fillWidth }}
        />
      )}
    </div>
  );
}
