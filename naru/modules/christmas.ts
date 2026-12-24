// The Christmas badge (migrations/0034): each profile that comes by on
// Christmas Day 2026 from 09:00 in Korea gets it, once, as the site checks
// its achievements (mutations/achievements.ts), and sees it as a card.
import type { MutationCtx } from "./core.js";
import { KST } from "./kst.js";

export const CHRISTMAS_BADGE = "01900000-0000-7000-8000-000000001225";
/** 25 December 2026, 09:00 in Korea, to the end of the day. */
export const CHRISTMAS_FROM = Date.parse("2026-12-25T09:00:00Z") - KST;
export const CHRISTMAS_UNTIL = Date.parse("2026-12-26T00:00:00Z") - KST;

/**
 * Gives the profile the Christmas badge on Christmas Day, shown by its
 * name when it has no other badge (as achievements' titles are); answers
 * it as a card when it was new (and the staff have not removed the badge).
 */
export async function christmasGift(ctx: MutationCtx, profileId: string) {
  if (ctx.now < CHRISTMAS_FROM || ctx.now >= CHRISTMAS_UNTIL) return null;
  const { rows } = await ctx.sql`
    INSERT INTO profile_badges (profile_id, badge_id, featured, granted_at, granted_by)
    SELECT ${profileId}, id,
      NOT EXISTS (SELECT 1 FROM profile_badges o WHERE o.profile_id = ${profileId}),
      ${ctx.now}, 'system'
    FROM badges
    WHERE id = ${CHRISTMAS_BADGE}
    ON CONFLICT DO NOTHING
    RETURNING badge_id`;
  if (!rows.length) return null;
  const { rows: badges } = await ctx.sql<{ name: string; emoji: string }>`
    SELECT name, emoji FROM badges WHERE id = ${CHRISTMAS_BADGE}`;
  const badge = badges[0];
  if (!badge) return null;
  return {
    key: "christmas",
    label: "산타가 다녀갔어요!",
    name: "크리스마스 선물",
    tier: 0,
    coins: 0,
    badge,
  };
}
