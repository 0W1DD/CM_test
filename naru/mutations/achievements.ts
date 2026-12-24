// Achievements: the site calls `check` after the acting profile does
// something, and shows what it newly reached.
import { actingProfile } from "../modules/access.js";
import { check as checkTiers, isChristmas } from "../modules/achievements.js";
import { argsOf, type MutationCtx, notFound } from "../modules/core.js";

/**
 * Grants the acting profile the tiers it has newly reached. On Christmas
 * Day, the member's other profiles (not bots) reach "메리 크리스마스" with
 * it, without a card of their own.
 */
export async function check(ctx: MutationCtx, args: unknown) {
  const profile = await actingProfile(ctx, argsOf(args).profile_id);
  if (profile.activated_at === null)
    notFound(ctx, "프로필을 찾을 수 없습니다.");
  const member = profile.membership.member;
  const reached = await checkTiers(ctx, profile.id, member);
  if (isChristmas(ctx.now)) {
    const { rows } = await ctx.sql<{ id: string }>`
      SELECT p.id FROM profiles p
      JOIN profile_owners o ON o.profile_id = p.id AND o.member = ${member} AND o.role = 'owner'
      WHERE p.id != ${profile.id} AND p.deleted_at IS NULL AND p.activated_at IS NOT NULL
        AND p.id NOT IN (SELECT profile_id FROM bots)`;
    for (const other of rows)
      await checkTiers(ctx, other.id, member, "christmas");
  }
  return { reached };
}
