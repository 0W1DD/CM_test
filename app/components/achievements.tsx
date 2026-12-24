// Achievements (naru/modules/achievements.ts): the watcher that, after the
// acting profile does something, asks what it newly reached and shows each
// as a card sliding up in the corner, one after another as on Steam, and
// the list on the events page's tab.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Lock, Trophy } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { ChristmasGift } from "~/components/christmas-gift";
import { useAuth } from "~/hooks/useAuth";
import { MUTATED, mutate, query } from "~/lib/naru";

const TIER = ["Ⅰ", "Ⅱ", "Ⅲ"];

interface Badge {
  name: string;
  emoji: string;
}

interface Reached {
  key: string;
  name: string;
  tier: number;
  coins: number;
  badge: Badge | null;
}

export interface AchievementRow {
  key: string;
  /** Null for a hidden achievement not yet found. */
  name: string | null;
  hidden: boolean;
  unit: string;
  progress: number;
  tiers: {
    tier: number;
    /** Null until it is the next tier to reach. */
    goal: number | null;
    coins: number;
    reached_at: string | null;
  }[];
  badge: { name: string; emoji: string } | null;
}

/**
 * Once for the site (root.tsx): checks the acting profile when it is
 * picked, and a moment after each thing it does.
 */
export function AchievementWatcher() {
  const { currentProfile } = useAuth();
  const queryClient = useQueryClient();
  const profileId = currentProfile?.id ?? null;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // The cards still to show; the first is on screen.
  const [queue, setQueue] = useState<Reached[]>([]);
  // The Christmas badge, while the acting profile holds it on the day.
  const [christmas, setChristmas] = useState<Badge | null>(null);
  const next = useCallback(() => setQueue((q) => q.slice(1)), []);

  useEffect(() => {
    if (!profileId) return;
    const run = async () => {
      let reached: Reached[];
      try {
        let gift: Badge | null;
        ({ reached, christmas: gift } = await mutate<{
          reached: Reached[];
          christmas: Badge | null;
        }>("achievements:check", { profile_id: profileId }));
        if (gift) {
          setChristmas(gift);
          queryClient.invalidateQueries({ queryKey: ["badges"] });
        }
      } catch {
        return; // not signed in, or the profile not active yet
      }
      if (!reached.length) return;
      setQueue((q) => [...q, ...reached]);
      queryClient.invalidateQueries({ queryKey: ["achievements"] });
      queryClient.invalidateQueries({ queryKey: ["badges"] });
      queryClient.invalidateQueries({ queryKey: ["shop-summary"] });
    };
    run();
    const later = () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(run, 1500);
    };
    window.addEventListener(MUTATED, later);
    return () => {
      window.removeEventListener(MUTATED, later);
      if (timer.current) clearTimeout(timer.current);
    };
  }, [profileId, queryClient]);

  const shown = queue[0];
  return (
    <>
      {christmas && <ChristmasGift badge={christmas} />}
      {shown && (
        <AchievementCard
          key={`${shown.key}:${shown.tier}`}
          reached={shown}
          onDone={next}
        />
      )}
    </>
  );
}

const CARD_MS = 5200;

/** A reached tier, sliding up above the fireplace and away again. */
function AchievementCard({
  reached: r,
  onDone,
}: {
  reached: Reached;
  onDone: () => void;
}) {
  useEffect(() => {
    const t = setTimeout(onDone, CARD_MS);
    return () => clearTimeout(t);
  }, [onDone]);
  return (
    <button
      type="button"
      className="achievement-pop"
      onClick={onDone}
      aria-live="polite"
      title="닫기"
    >
      <span className="achievement-pop-icon" aria-hidden>
        {r.badge?.emoji ?? "🏆"}
      </span>
      <span className="min-w-0 text-left">
        <span className="block text-[11px] text-[#8f98a0]">업적 달성!</span>
        <span className="block truncate font-semibold text-white">
          {r.name} {TIER[r.tier - 1]}
        </span>
        <span className="block text-xs text-[#acb2b8]">
          {r.coins > 0 && `코인 +${r.coins}`}
          {r.badge && ` · 뱃지 「${r.badge.name}」`}
        </span>
      </span>
    </button>
  );
}

/** The events page's tab: every achievement, and how far along it is. */
export function AchievementsTab() {
  const { currentProfile } = useAuth();
  const profileId = currentProfile?.id;
  const { data, isLoading } = useQuery({
    queryKey: ["achievements", profileId],
    queryFn: () =>
      query<AchievementRow[]>("achievements:list", { profile_id: profileId }),
    enabled: !!profileId,
    staleTime: 30_000,
  });
  if (!profileId)
    return (
      <p className="text-sm text-muted-foreground">
        프로필을 고르면 업적을 볼 수 있어요.
      </p>
    );
  if (isLoading || !data)
    return <p className="text-sm text-muted-foreground">불러오는 중...</p>;
  return (
    <section className="framed bg-card p-5 space-y-4">
      <div>
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <Trophy className="h-5 w-5 text-primary" />
          업적
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          업적을 달성하면 보상을 받을 수 있습니다.
        </p>
      </div>
      <ul className="space-y-3">
        {data.map((a) => {
          if (a.hidden)
            return (
              <li
                key={a.key}
                className="flex items-center gap-2 border-[1.5px] border-dashed border-[var(--frame)] bg-background p-3 text-muted-foreground"
              >
                <Lock className="h-4 w-4" />
                <span className="font-semibold">숨겨진 업적</span>
              </li>
            );
          const next = a.tiers.find((t) => !t.reached_at);
          const goal = next?.goal ?? 1;
          const pct = next
            ? Math.min(100, Math.round((a.progress / goal) * 100))
            : 100;
          return (
            <li
              key={a.key}
              className="border-[1.5px] border-[var(--frame)] bg-background p-3"
            >
              <span className="font-semibold">{a.name}</span>
              <div className="mt-2 flex items-center gap-2">
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-primary"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <span className="text-xs tabular-nums text-muted-foreground whitespace-nowrap">
                  {next
                    ? `${a.progress.toLocaleString()} / ${goal.toLocaleString()}${a.unit}`
                    : "모두 달성!"}
                </span>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
                {a.tiers.map((t) => (
                  <span
                    key={t.tier}
                    className={`achievement-tier ${t.reached_at ? "is-reached" : ""}`}
                    title={
                      t.reached_at
                        ? `${new Date(t.reached_at).toLocaleDateString("ko-KR")} 달성`
                        : undefined
                    }
                  >
                    {TIER[t.tier - 1]}{" "}
                    {t.goal === null
                      ? "???"
                      : `${t.goal.toLocaleString()}${a.unit}`}
                  </span>
                ))}
                {a.badge ? (
                  <span className="profile-badge" title="뱃지">
                    <span aria-hidden>{a.badge.emoji}</span>
                    <span>{a.badge.name}</span>
                  </span>
                ) : (
                  <span className="achievement-tier">뱃지 ???</span>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <p className="text-center text-sm text-muted-foreground">
        새로운 업적은 추후 업데이트 예정입니다.
      </p>
    </section>
  );
}
