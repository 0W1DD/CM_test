import { KST } from "./kst.js";
export const CHRISTMAS_BADGE = "01900000-0000-7000-8000-000000001225";
/** 25 December 2026, 09:00 in Korea, to the end of the day. */
export const CHRISTMAS_FROM = Date.parse("2026-12-25T09:00:00Z") - KST;
export const CHRISTMAS_UNTIL = Date.parse("2026-12-26T00:00:00Z") - KST;
/**
 * On Christmas Day, gives every active profile the member owns (not bots)
 * the Christmas badge, shown by a profile's name when it has no other
 * badge (as achievements' titles are). Answers the badge while the acting
 * profile holds it on the day, for the site to show it arriving once in
 * each browser; null otherwise, or once the staff have removed the badge.
 */
export async function christmasGift(ctx, profileId, member) {
    if (ctx.now < CHRISTMAS_FROM || ctx.now >= CHRISTMAS_UNTIL)
        return null;
    await ctx.sql `
    INSERT INTO profile_badges (profile_id, badge_id, featured, granted_at, granted_by)
    SELECT p.id, b.id,
      NOT EXISTS (SELECT 1 FROM profile_badges o WHERE o.profile_id = p.id),
      ${ctx.now}, 'system'
    FROM profiles p
    JOIN profile_owners o ON o.profile_id = p.id AND o.member = ${member} AND o.role = 'owner'
    JOIN badges b ON b.id = ${CHRISTMAS_BADGE}
    WHERE p.deleted_at IS NULL AND p.activated_at IS NOT NULL
      AND p.id NOT IN (SELECT profile_id FROM bots)
    ON CONFLICT DO NOTHING`;
    const { rows } = await ctx.sql `
    SELECT b.name, b.emoji FROM badges b
    JOIN profile_badges pb ON pb.badge_id = b.id AND pb.profile_id = ${profileId}
    WHERE b.id = ${CHRISTMAS_BADGE}`;
    return rows[0] ?? null;
}
