// The photo behind the whole site: the forest, and from Christmas Day 2026
// at 09:00 in Korea the snowy path at night ("Snowy forest path illuminated
// by streetlights at night" by Sam Tsonis on Unsplash, Unsplash License),
// switching over on an open page too.
import { useEffect, useState } from "react";
import bgForest from "~/assets/bg-forest.webp";
import bgWinterNight from "~/assets/bg-winter-night.webp";

/** 25 December 2026, 09:00 in Korea. */
const CHRISTMAS_FROM = Date.parse("2026-12-25T09:00:00+09:00");

export function BackgroundPhoto() {
  // Decided after the page loads: the page is prerendered at build time,
  // and hydrating would keep the prerendered photo.
  const [christmas, setChristmas] = useState(false);
  useEffect(() => {
    const timer = setTimeout(
      () => setChristmas(true),
      Math.max(0, CHRISTMAS_FROM - Date.now()),
    );
    return () => clearTimeout(timer);
  }, []);
  const photo = christmas ? bgWinterNight : bgForest;
  return (
    <div
      className="bg-photo"
      aria-hidden
      style={{
        backgroundImage: `linear-gradient(color-mix(in srgb, var(--ground) 18%, transparent), color-mix(in srgb, var(--ground) 18%, transparent)), url(${photo})`,
      }}
    />
  );
}
