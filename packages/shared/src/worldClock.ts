// The clock is shared by Workers, the inspector and the city's lighting.
// Keep minutes integral at a boundary rather than rounding up to the next day.
export const WORLD_HOUR_MS = 120_000;
export const WORLD_DAY_MS = WORLD_HOUR_MS * 24;
export function worldMoment(now: number) {
  const day = Math.floor(now / WORLD_DAY_MS);
  const minute = Math.floor((now - day * WORLD_DAY_MS) / (WORLD_HOUR_MS / 60));
  return { day, minute, hour: minute / 60 };
}
