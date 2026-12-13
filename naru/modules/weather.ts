// The daily weather post: a made-up forecast of the community's world, by
// day and by night (temperature and how it feels, the sky, snow or rain,
// the wind), with the snow lying on the ground and what to watch out for.
// Each day follows on from the one before, a little warmer or colder,
// clearer or cloudier. There is no scheduler, so the first call after 09:00
// in Korea posts it (publishDue runs it), dated 09:00 as if posted then.
import { botProfileId } from "./commands.js";
import { settingsOf } from "./community.js";
import { type Ctx, type MutationCtx, uuidv7 } from "./core.js";
import { randomInt } from "./random.js";

const KST = 9 * 3_600_000;

export const SKIES = ["맑음", "구름 조금", "구름 많음", "흐림"] as const;
export const FALLS = [
  "눈·비 없음",
  "눈 조금",
  "눈",
  "함박눈",
  "폭설",
  "진눈깨비",
  "비",
] as const;
export const WINDS = [
  "바람 없음",
  "바람 약함",
  "바람 조금 강함",
  "바람 강함",
  "눈보라",
] as const;

type Sky = (typeof SKIES)[number];
type Fall = (typeof FALLS)[number];
type Wind = (typeof WINDS)[number];

/** Half a day: by day or by night. */
export interface Half {
  temp: number;
  feels: number;
  sky: Sky;
  fall: Fall;
  wind: Wind;
}

export interface Forecast {
  day: Half;
  night: Half;
  /** Snow lying on the ground, in centimetres. */
  snowCm: number;
  warnings: string[];
}

/** How fast each wind blows (m/s), for how cold it feels. */
const WIND_SPEED: Record<Wind, number> = {
  "바람 없음": 0,
  "바람 약함": 2,
  "바람 조금 강함": 5,
  "바람 강함": 9,
  눈보라: 13,
};

/** What each fall adds to the snow on the ground (cm); rain melts it. */
const SNOW_CM: Record<Fall, number> = {
  "눈·비 없음": 0,
  "눈 조금": 1,
  눈: 3,
  함박눈: 6,
  폭설: 12,
  진눈깨비: -1,
  비: -3,
};

const SNOWING: readonly Fall[] = ["눈 조금", "눈", "함박눈", "폭설"];

const clamp = (n: number, low: number, high: number) =>
  Math.min(high, Math.max(low, n));

/** A whole number from `low` to `high`, both included. */
const between = (low: number, high: number) => low + randomInt(high - low + 1);

/** One of `options`, each as likely as its weight. */
function weighted<T>(options: readonly [T, number][]): T {
  let roll = randomInt(options.reduce((sum, [, w]) => sum + w, 0));
  for (const [option, w] of options) {
    if (roll < w) return option;
    roll -= w;
  }
  return (options[0] as [T, number])[0];
}

/** The sky next to `sky`: mostly the same, or one step clearer or cloudier. */
function nextSky(sky: Sky | null): Sky {
  if (sky === null) return SKIES[randomInt(SKIES.length)] as Sky;
  const at =
    SKIES.indexOf(sky) +
    weighted<number>([
      [-1, 1],
      [0, 2],
      [1, 1],
    ]);
  return SKIES[clamp(at, 0, SKIES.length - 1)] as Sky;
}

/**
 * What falls from `sky` at `temp`: nothing from a clear sky; from clouds,
 * rain above freezing, sleet around it, snow below it, heavy snow only
 * from an overcast one.
 */
function fallFrom(sky: Sky, temp: number): Fall {
  if (sky === "맑음" || sky === "구름 조금") return "눈·비 없음";
  const overcast = sky === "흐림";
  if (randomInt(4) < (overcast ? 1 : 2)) return "눈·비 없음";
  if (temp >= 3) return "비";
  if (temp >= 1)
    return weighted<Fall>([
      ["진눈깨비", 2],
      ["비", 1],
    ]);
  if (temp >= -1) return "진눈깨비";
  return overcast
    ? weighted<Fall>([
        ["눈 조금", 2],
        ["눈", 3],
        ["함박눈", 2],
        ["폭설", 1],
      ])
    : weighted<Fall>([
        ["눈 조금", 2],
        ["눈", 1],
      ]);
}

/** The wind: mostly still; a strong wind in snow is a blizzard. */
function windWith(fall: Fall): Wind {
  const wind = weighted<Wind>([
    ["바람 없음", 4],
    ["바람 약함", 3],
    ["바람 조금 강함", 2],
    ["바람 강함", 1],
  ]);
  const heavy = fall === "함박눈" || fall === "폭설";
  if (wind === "바람 강함" && SNOWING.includes(fall)) return "눈보라";
  if (heavy && wind === "바람 조금 강함" && randomInt(3) === 0) return "눈보라";
  return wind;
}

/** How cold `temp` feels in `wind` (the Korea Meteorological Administration's wind chill). */
export function feelsLike(temp: number, wind: Wind) {
  const kmh = WIND_SPEED[wind] * 3.6;
  if (kmh < 4.8) return temp;
  const v = kmh ** 0.16;
  return Math.round(13.12 + 0.6215 * temp - 11.37 * v + 0.3965 * v * temp);
}

function half(temp: number, sky: Sky): Half {
  const fall = fallFrom(sky, temp);
  const wind = windWith(fall);
  return { temp, feels: feelsLike(temp, wind), sky, fall, wind };
}

/** What to watch out for, from the day's weather. */
function warningsOf(f: Omit<Forecast, "warnings">): string[] {
  const both = [f.day, f.night];
  const warnings: string[] = [];
  const wet = both.some((h) => h.fall === "비" || h.fall === "진눈깨비");
  const thaw = f.day.temp >= 1 && f.snowCm > 0;
  if ((wet || thaw) && f.night.temp < 0) warnings.push("빙판길 주의");
  if (both.some((h) => h.wind === "바람 강함" || h.wind === "눈보라"))
    warnings.push("바람 주의");
  if (both.some((h) => h.fall === "폭설")) warnings.push("폭설 주의");
  if (both.some((h) => SNOWING.includes(h.fall)))
    warnings.push("집 들어오기 전 눈을 털 것");
  if (f.night.feels <= -12) warnings.push("한파 주의");
  return warnings;
}

/** Today's forecast, following on from yesterday's (null on the first day). */
export function forecast(previous: Forecast | null): Forecast {
  const dayTemp = clamp(
    previous ? previous.day.temp + between(-2, 2) : between(-3, 4),
    -3,
    4,
  );
  const nightTemp = clamp(
    Math.min(dayTemp - between(4, 8), dayTemp - 1),
    -10,
    -2,
  );
  const day = half(dayTemp, nextSky(previous?.night.sky ?? null));
  const night = half(nightTemp, nextSky(day.sky));
  let snowCm = previous?.snowCm ?? 0;
  for (const h of [day, night]) snowCm += SNOW_CM[h.fall];
  // A day above freezing melts some of it.
  if (day.temp >= 3) snowCm -= 2;
  else if (day.temp >= 1) snowCm -= 1;
  snowCm = clamp(snowCm, 0, 80);
  const f = { day, night, snowCm };
  return { ...f, warnings: warningsOf(f) };
}

const degrees = (n: number) => `${n}°C`;

/**
 * Items joined by " · ", each kept whole (no-break spaces inside), so a
 * line too long for a phone wraps between items, not inside "바람 조금 강함".
 */
const items = (parts: string[]) =>
  parts.map((part) => part.replaceAll(" ", "\u00a0")).join(" · ");

function line(label: string, h: Half) {
  return items([
    `${label} ${degrees(h.temp)}(체감 ${degrees(h.feels)})`,
    h.sky,
    h.fall,
    h.wind,
  ]);
}

/**
 * The post: a title line, by day, by night, then the snow on the ground and
 * the warnings. Lines end in two spaces, Markdown's line break.
 */
export function weatherText(f: Forecast) {
  const last = items([
    f.snowCm > 0 ? `적설 ${f.snowCm}cm` : "적설 없음",
    ...f.warnings,
  ]);
  return ["[오늘의 날씨]", line("낮", f.day), line("밤", f.night), last].join(
    "  \n",
  );
}

/** A moment's Korean date, "YYYY-MM-DD". */
const kstDay = (ms: number) => new Date(ms + KST).toISOString().slice(0, 10);

/** 09:00 in Korea on the Korean date `day`. */
const nineOn = (day: string) => Date.parse(`${day}T00:00:00Z`);

/** The forecast posted on `day`, if any. */
export async function forecastOn(ctx: Ctx, day: string) {
  const { rows } = await ctx.sql<{ data: string; post_id: string | null }>`
    SELECT data, post_id FROM weather_days WHERE day = ${day}`;
  const row = rows[0];
  return row
    ? { forecast: JSON.parse(row.data) as Forecast, postId: row.post_id }
    : null;
}

/**
 * Posts today's weather as the community bot, once, from 09:00 in Korea,
 * while the owner has it on and the community runs. Dated 09:00.
 */
export async function postDailyWeather(ctx: MutationCtx) {
  const day = kstDay(ctx.now);
  const nine = nineOn(day);
  if (ctx.now < nine) return;
  const settings = await settingsOf(ctx);
  if (
    !settings ||
    settings.daily_weather !== 1 ||
    nine < settings.starts_at ||
    ctx.now > settings.ends_at
  )
    return;
  // Following on from the last day posted (yesterday, unless days went by).
  const { rows: last } = await ctx.sql<{ data: string }>`
    SELECT data FROM weather_days WHERE day < ${day} ORDER BY day DESC LIMIT 1`;
  const previous = last[0] ? (JSON.parse(last[0].data) as Forecast) : null;
  const f = forecast(previous);
  // Claim the day first: a call alongside this one posts nothing.
  const { changes } = await ctx.sql`
    INSERT INTO weather_days (day, data, created_at)
    VALUES (${day}, ${JSON.stringify(f)}, ${ctx.now})
    ON CONFLICT (day) DO NOTHING`;
  if (!changes) return;
  const bot = await botProfileId(ctx);
  const { rows } = await ctx.sql<{ member: string }>`
    SELECT member FROM profile_owners
    WHERE profile_id = ${bot} AND role = 'owner' LIMIT 1`;
  const id = uuidv7(nine);
  await ctx.sql`
    INSERT INTO posts (id, content, author_id, created_by, published_at,
      bumped_at, created_at, updated_at)
    VALUES (${id}, ${weatherText(f)}, ${bot}, ${rows[0]?.member ?? "system"},
      ${nine}, ${nine}, ${nine}, ${nine})`;
  await ctx.sql`UPDATE weather_days SET post_id = ${id} WHERE day = ${day}`;
}
