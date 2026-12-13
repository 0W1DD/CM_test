// The daily weather post: a made-up forecast of the community's world, by
// day and by night (temperature and how it feels, the sky, snow or rain,
// the wind and where it blows from), with the snow lying on the ground and
// what to watch out for. Each day follows on from the one before, a little
// warmer or colder, clearer or cloudier; now and then comes a cold snap or
// a mild day, and rarely an aurora or diamond dust. There is no scheduler,
// so the first call after 09:00 in Korea posts it (publishDue runs it),
// dated 09:00 as if posted then.
import { botProfileId } from "./commands.js";
import { settingsOf } from "./community.js";
import { type Ctx, type MutationCtx, uuidv7 } from "./core.js";
import { randomInt } from "./random.js";

const KST = 9 * 3_600_000;

/** How cloudy, clearest first: the sky moves a step at a time. */
export const CLOUDS = [
  "쾌청",
  "맑음",
  "구름 조금",
  "구름 많음",
  "흐림",
  "잔뜩 흐림",
] as const;

/** What falls; display adds "한때", "늦게" or "뒤 그침" now and then. */
export const FALLS = [
  "눈·비 없음",
  "눈발 날림",
  "다이아몬드 더스트",
  "가랑눈",
  "싸락눈",
  "눈 조금",
  "눈",
  "함박눈",
  "폭설",
  "진눈깨비",
  "어는비",
  "이슬비",
  "비",
] as const;
type Fall = (typeof FALLS)[number];

/** How the wind blows, stillest first. */
export const WINDS = [
  "고요함",
  "바람 없음",
  "산들바람",
  "바람 약함",
  "바람 조금 강함",
  "찬 바람",
  "바람 강함",
  "돌풍",
  "강풍",
  "눈보라",
  "칼바람",
] as const;
type Wind = (typeof WINDS)[number];

export const SNOWING: readonly Fall[] = [
  "가랑눈",
  "싸락눈",
  "눈 조금",
  "눈",
  "함박눈",
  "폭설",
];
const RAINING: readonly Fall[] = ["진눈깨비", "어는비", "이슬비", "비"];
export const CALM: readonly Wind[] = ["고요함", "바람 없음"];
const STRONG: readonly Wind[] = [
  "바람 강함",
  "돌풍",
  "강풍",
  "눈보라",
  "칼바람",
];

/** Half a day: by day or by night. What is shown, and what it was made from. */
export interface Half {
  temp: number;
  feels: number;
  /** How cloudy (an index of CLOUDS). */
  cloud: number;
  sky: string;
  fall: Fall;
  fallText: string;
  wind: Wind;
  windText: string;
}

export interface Forecast {
  /** The day's temperature before a cold snap or a mild day: tomorrow follows on from it. */
  baseDay: number;
  event: "한파" | "포근" | null;
  day: Half;
  night: Half;
  /** Snow lying on the ground, in centimetres. */
  snowCm: number;
  snowText: string;
  warnings: string[];
}

/** How fast each wind blows (m/s), for how cold it feels. */
const WIND_SPEED: Record<Wind, number> = {
  고요함: 0,
  "바람 없음": 0,
  산들바람: 2,
  "바람 약함": 3,
  "바람 조금 강함": 5,
  "찬 바람": 6,
  "바람 강함": 9,
  돌풍: 11,
  강풍: 14,
  눈보라: 13,
  칼바람: 12,
};

/** What each fall adds to the snow on the ground (cm); rain melts it. */
const SNOW_CM: Record<Fall, number> = {
  "눈·비 없음": 0,
  "눈발 날림": 0,
  "다이아몬드 더스트": 0,
  가랑눈: 1,
  싸락눈: 1,
  "눈 조금": 1,
  눈: 3,
  함박눈: 6,
  폭설: 12,
  진눈깨비: -1,
  어는비: -1,
  이슬비: -1,
  비: -3,
};

const clamp = (n: number, low: number, high: number) =>
  Math.min(high, Math.max(low, n));

/** A whole number from `low` to `high`, both included. */
const between = (low: number, high: number) => low + randomInt(high - low + 1);

/** True one time in `n`. */
const oneIn = (n: number) => randomInt(n) === 0;

/** One of `options`, each as likely as its weight. */
function weighted<T>(options: readonly [T, number][]): T {
  let roll = randomInt(options.reduce((sum, [, w]) => sum + w, 0));
  for (const [option, w] of options) {
    if (roll < w) return option;
    roll -= w;
  }
  return (options[0] as [T, number])[0];
}

/** The cloud next to `cloud`: mostly the same, or one step either way. */
function nextCloud(cloud: number | null) {
  if (cloud === null) return randomInt(CLOUDS.length);
  const step = weighted<number>([
    [-1, 1],
    [0, 2],
    [1, 1],
  ]);
  return clamp(cloud + step, 0, CLOUDS.length - 1);
}

/**
 * What falls from `cloud` at `temp`: nothing from a clear sky (but diamond
 * dust on a bitter one); from clouds, rain above freezing, sleet and
 * freezing rain around it, snow below it, heavy snow only when overcast.
 */
function fallFrom(cloud: number, temp: number): Fall {
  if (cloud <= 2)
    return cloud <= 1 && temp <= -10 && oneIn(4)
      ? "다이아몬드 더스트"
      : "눈·비 없음";
  if (cloud === 3) {
    if (oneIn(2)) return temp <= 0 && oneIn(4) ? "눈발 날림" : "눈·비 없음";
    if (temp >= 3) return "이슬비";
    if (temp >= 1)
      return weighted<Fall>([
        ["진눈깨비", 2],
        ["이슬비", 1],
      ]);
    if (temp === 0) return "진눈깨비";
    if (temp === -1)
      return weighted<Fall>([
        ["진눈깨비", 2],
        ["어는비", 1],
      ]);
    return weighted<Fall>([
      ["가랑눈", 2],
      ["싸락눈", 1],
      ["눈 조금", 2],
      ["눈", 1],
    ]);
  }
  const heavy = cloud === 5;
  if (randomInt(heavy ? 6 : 4) === 0) return "눈·비 없음";
  if (temp >= 3)
    return heavy
      ? "비"
      : weighted<Fall>([
          ["비", 2],
          ["이슬비", 1],
        ]);
  if (temp >= 1)
    return weighted<Fall>([
      ["진눈깨비", 2],
      ["비", 1],
    ]);
  if (temp === 0) return "진눈깨비";
  if (temp === -1)
    return weighted<Fall>([
      ["진눈깨비", heavy ? 1 : 2],
      ["어는비", 1],
    ]);
  return heavy
    ? weighted<Fall>([
        ["눈", 2],
        ["함박눈", 3],
        ["폭설", 2],
      ])
    : weighted<Fall>([
        ["싸락눈", 1],
        ["눈 조금", 2],
        ["눈", 3],
        ["함박눈", 2],
        ["폭설", 1],
      ]);
}

/** A fall as shown: now and then "한때 눈", "늦게 비" or "함박눈 뒤 그침". */
function fallText(fall: Fall) {
  if (!SNOWING.includes(fall) && !RAINING.includes(fall)) return fall;
  return weighted<string>([
    [fall, 12],
    [`한때 ${fall}`, 1],
    [`늦게 ${fall}`, 1],
    [`${fall} 뒤 그침`, 1],
  ]);
}

/**
 * How the wind blows: often still; a cold wind only in the cold; a strong
 * one in snow is a blizzard.
 */
function windOf(temp: number, fall: Fall): Wind {
  const wind = weighted<Wind>([
    ["고요함", 2],
    ["바람 없음", 6],
    ["산들바람", 3],
    ["바람 약함", 3],
    ["바람 조금 강함", 3],
    ["찬 바람", 2],
    ["바람 강함", 2],
    ["돌풍", 1],
    ["강풍", 1],
  ]);
  if (wind === "찬 바람" && temp > -3) return "바람 조금 강함";
  if (SNOWING.includes(fall) && ["바람 강함", "돌풍", "강풍"].includes(wind))
    return "눈보라";
  return wind;
}

/** Where the wind blows from: the south on a mild day, the north in the cold. */
function directionOf(temp: number, event: Forecast["event"]) {
  if (event === "포근")
    return weighted<string>([
      ["남풍", 3],
      ["동풍", 1],
      ["서풍", 1],
    ]);
  if (event === "한파" || temp <= -5)
    return weighted<string>([
      ["북풍", 3],
      ["북서풍", 3],
      ["서풍", 1],
    ]);
  return weighted<string>([
    ["북풍", 1],
    ["북서풍", 2],
    ["서풍", 2],
    ["동풍", 1],
    ["남풍", 1],
  ]);
}

/** A wind as shown: "북서풍 강함", "찬 북풍", "북풍 강풍", or as it is. */
function windText(wind: Wind, direction: string) {
  if (wind.startsWith("바람 ") && !CALM.includes(wind))
    return wind.replace("바람", direction);
  if (wind === "찬 바람") return `찬 ${direction}`;
  if (wind === "강풍") return `${direction} 강풍`;
  return wind;
}

/** How cold `temp` feels in `wind` (the Korea Meteorological Administration's wind chill). */
export function feelsLike(temp: number, wind: Wind) {
  const kmh = WIND_SPEED[wind] * 3.6;
  if (kmh < 4.8) return temp;
  const v = kmh ** 0.16;
  return Math.round(13.12 + 0.6215 * temp - 11.37 * v + 0.3965 * v * temp);
}

/**
 * The sky as shown: fog on a still, dry morning or night; on a clear night,
 * the stars or the moon, and rarely an aurora.
 */
function skyText(cloud: number, night: boolean, fall: Fall, wind: Wind) {
  if (fall === "눈·비 없음" && CALM.includes(wind) && oneIn(night ? 6 : 8))
    return oneIn(3) ? "짙은 안개" : "옅은 안개";
  if (night && cloud <= 1) {
    if (oneIn(12)) return "오로라";
    return weighted<string>([
      ["별이 총총", 4],
      ["달 밝음", 3],
      ["달무리", 2],
      [CLOUDS[cloud] as string, 2],
    ]);
  }
  return CLOUDS[cloud] as string;
}

function half(
  temp: number,
  cloud: number,
  night: boolean,
  event: Forecast["event"],
): Half {
  const fall = fallFrom(cloud, temp);
  let wind = windOf(temp, fall);
  const feels = feelsLike(temp, wind);
  if (feels <= -15 && ["찬 바람", "바람 강함", "돌풍", "강풍"].includes(wind))
    wind = "칼바람";
  return {
    temp,
    feels,
    cloud,
    sky: skyText(cloud, night, fall, wind),
    fall,
    fallText: fallText(fall),
    wind,
    windText: windText(wind, directionOf(temp, event)),
  };
}

/** What to watch out for, from the day's weather (and yesterday's). */
function warningsOf(
  f: Omit<Forecast, "warnings" | "snowText">,
  previous: Forecast | null,
): string[] {
  const both = [f.day, f.night];
  const any = (test: (h: Half) => boolean) => both.some(test);
  const warnings: string[] = [];
  const wet = any((h) => RAINING.includes(h.fall));
  const thaw = f.day.temp >= 1 && f.snowCm > 0;
  if ((wet || thaw) && f.night.temp < 0) warnings.push("빙판길 주의");
  if (any((h) => STRONG.includes(h.wind))) warnings.push("바람 주의");
  if (any((h) => h.fall === "폭설")) warnings.push("폭설 주의");
  if (any((h) => SNOWING.includes(h.fall)))
    warnings.push("집 들어오기 전 눈을 털 것");
  if (f.event === "한파" || f.night.feels <= -12) warnings.push("한파 주의");
  if (f.night.temp <= -12) warnings.push("동파 주의");
  if (previous?.event === "포근" && f.night.temp < 0)
    warnings.push("고드름 주의");
  if (any((h) => h.sky === "짙은 안개" || h.wind === "눈보라"))
    warnings.push("시야 주의");
  if (f.day.feels <= -8) warnings.push("장갑 챙길 것");
  if (any((h) => h.fall === "비" || h.fall === "이슬비"))
    warnings.push("우산 챙길 것");
  if (f.snowCm >= 20) warnings.push("지붕 눈 쌓임 주의");
  return warnings;
}

/** The snow on the ground as shown: "적설 5cm", "쌓인 눈 5cm", or ankle-deep. */
function snowText(cm: number) {
  if (cm <= 0) return "적설 없음";
  if (cm >= 20) return `발목까지 쌓임(${cm}cm)`;
  return oneIn(2) ? `적설 ${cm}cm` : `쌓인 눈 ${cm}cm`;
}

/** Today's forecast, following on from the last one (null on the first day). */
export function forecast(previous: Forecast | null): Forecast {
  const lastBase = previous ? (previous.baseDay ?? previous.day.temp) : null;
  const baseDay = clamp(
    lastBase === null ? between(-6, 4) : lastBase + between(-3, 3),
    -8,
    6,
  );
  // Now and then (one day in ten) a cold snap or a mild day.
  const event: Forecast["event"] = oneIn(10)
    ? oneIn(2)
      ? "한파"
      : "포근"
    : null;
  const shift = event === "한파" ? -5 : event === "포근" ? 4 : 0;
  const dayTemp = baseDay + shift;
  const nightTemp = Math.min(
    clamp(baseDay - between(3, 9), -16, -1) + shift,
    dayTemp - 1,
  );
  const day = half(
    dayTemp,
    nextCloud(previous?.night.cloud ?? null),
    false,
    event,
  );
  const night = half(nightTemp, nextCloud(day.cloud), true, event);
  let snowCm = previous?.snowCm ?? 0;
  for (const h of [day, night]) snowCm += SNOW_CM[h.fall];
  // A day above freezing melts some of it.
  if (day.temp >= 5) snowCm -= 4;
  else if (day.temp >= 3) snowCm -= 2;
  else if (day.temp >= 1) snowCm -= 1;
  snowCm = clamp(snowCm, 0, 80);
  const f = { baseDay, event, day, night, snowCm };
  return {
    ...f,
    snowText: snowText(snowCm),
    warnings: warningsOf(f, previous),
  };
}

const degrees = (n: number) => `${n}°C`;

/**
 * Items joined by " · ", each kept whole (no-break spaces inside), so a
 * line too long for a phone wraps between items, not inside "북서풍 조금 강함".
 */
const items = (parts: string[]) =>
  parts.map((part) => part.replaceAll(" ", " ")).join(" · ");

function line(label: string, h: Half) {
  return items([
    `${label} ${degrees(h.temp)}(체감 ${degrees(h.feels)})`,
    h.sky,
    h.fallText,
    h.windText,
  ]);
}

/** The first line of the post (pages know the post by it). */
export const WEATHER_TITLE = "[오늘의 날씨]";

/**
 * The post, as a code block: a title line, by day, by night, then the snow
 * on the ground and the warnings.
 */
export function weatherText(f: Forecast) {
  const last = items([f.snowText, ...f.warnings]);
  return [
    "```",
    WEATHER_TITLE,
    line("낮", f.day),
    line("밤", f.night),
    last,
    "```",
  ].join("\n");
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
  // Every posts mutation runs this: once today's is up, stop at one read.
  // Else follow on from the last day posted (yesterday, unless days went by).
  const { rows: last } = await ctx.sql<{ day: string; data: string }>`
    SELECT day, data FROM weather_days WHERE day <= ${day} ORDER BY day DESC LIMIT 1`;
  if (last[0]?.day === day) return;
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
