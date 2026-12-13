// Korean time (UTC+9, no daylight saving), which the community's days follow:
// the check-in, the gift exchange's week, the random box's once a day and
// the daily weather post.

export const HOUR = 3_600_000;
export const KST = 9 * HOUR;

/** A moment's Korean date, "YYYY-MM-DD". */
export const kstDay = (ms: number) =>
  new Date(ms + KST).toISOString().slice(0, 10);

/** When the Korean day `ms` falls on began. */
export const kstDayStart = (ms: number) =>
  Date.parse(`${kstDay(ms)}T00:00:00Z`) - KST;
