// The daily weather post as the owner sees it: on or off, and today's.
import { requireOwner } from "../modules/access.js";
import { settingsOf } from "../modules/community.js";
import type { QueryCtx } from "../modules/core.js";
import { forecastOn, weatherText } from "../modules/weather.js";

/** Whether it is on, and the last forecast posted (its day and text). */
export async function status(ctx: QueryCtx) {
  await requireOwner(ctx);
  const settings = await settingsOf(ctx);
  const { rows } = await ctx.sql<{ day: string }>`
    SELECT day FROM weather_days ORDER BY day DESC LIMIT 1`;
  const day = rows[0]?.day ?? null;
  const last = day ? await forecastOn(ctx, day) : null;
  return {
    on: settings?.daily_weather === 1,
    last: last && day ? { day, text: weatherText(last.forecast) } : null,
  };
}
