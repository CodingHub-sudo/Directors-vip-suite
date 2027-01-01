export function playbackDurationSeconds(durationSeconds: number): number {
  if (!Number.isFinite(durationSeconds) || durationSeconds === 0) return 5;
  return durationSeconds < 0 ? 1 : durationSeconds;
}
