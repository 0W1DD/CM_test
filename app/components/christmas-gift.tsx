// The Christmas badge (naru/modules/christmas.ts) arriving: the gift
// exchange's own gift box, opening onto the badge. Once in each browser.
import { useEffect, useState } from "react";
import { GiftArrivalOverlay } from "~/components/gift-arrival";

const SEEN = "commung-christmas-2026-seen";

function seen() {
  try {
    return localStorage.getItem(SEEN) === "1";
  } catch {
    return true;
  }
}

export function ChristmasGift({
  badge,
}: {
  badge: { name: string; emoji: string };
}) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (seen()) return;
    // After the page has settled, and not over the first-visit tour or a
    // week's gifts arriving.
    const timer = setInterval(() => {
      if (document.querySelector(".tour-root, .gift-arrival")) return;
      clearInterval(timer);
      setShow(true);
    }, 1200);
    return () => clearInterval(timer);
  }, []);
  if (!show) return null;
  return (
    <GiftArrivalOverlay
      gifts={[]}
      content={
        <div className="space-y-2">
          <p className="font-semibold">선물이 왔습니다:</p>
          <p>
            뱃지: {badge.emoji} {badge.name}
          </p>
        </div>
      }
      onClose={() => {
        setShow(false);
        try {
          localStorage.setItem(SEEN, "1");
        } catch {}
      }}
    />
  );
}
