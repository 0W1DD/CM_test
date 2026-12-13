// The daily weather post (modules/weather.ts): turning it on and off, and
// posting today's when it is due.
import { requireMembership, requireOwner } from "../modules/access.js";
import { argsOf, invalid, type MutationCtx } from "../modules/core.js";
import { postDailyWeather } from "../modules/weather.js";

/** Posts today's weather if 09:00 has come (the timeline calls it as it opens). */
export async function settle(ctx: MutationCtx) {
  await requireMembership(ctx);
  await postDailyWeather(ctx);
  return null;
}

/**
 * Turns the daily weather post on or off (`on`; the owner). Turned on after
 * 09:00, today's is posted at once.
 */
export async function setEnabled(ctx: MutationCtx, args: unknown) {
  await requireOwner(ctx);
  const on = argsOf(args).on;
  if (typeof on !== "boolean") invalid(ctx, "켜기/끄기를 골라 주세요.");
  await ctx.sql`UPDATE settings SET daily_weather = ${on ? 1 : 0} WHERE id = 1`;
  if (on) await postDailyWeather(ctx);
  return { on };
}
