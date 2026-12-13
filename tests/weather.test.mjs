import assert from "node:assert/strict";
import test from "node:test";
import { CALM, CLOUDS, FALLS, forecast, SNOWING, WINDS, weatherText } from "../dist/_naru/modules/weather.js";
import { as, community, refusal } from "./helpers.mjs";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
// Tuesday 15 December 2026, 08:00 in Korea (09:00 there is 00:00 UTC).
const TUESDAY_8 = Date.parse("2026-12-14T23:00:00Z");
const NINE = Date.parse("2026-12-15T00:00:00Z");

const weatherPosts = (site) =>
  site.rows(
    `SELECT po.id, po.content, po.created_at, po.published_at, p.username
     FROM posts po JOIN profiles p ON p.id = po.author_id
     WHERE po.content LIKE ? AND po.deleted_at IS NULL ORDER BY po.created_at`,
    "```\n[오늘의 날씨]%",
  );

test("the owner turns the daily weather on; it is posted once a day from 09:00, dated 09:00", async () => {
  const { site, profiles } = await community({ now: TUESDAY_8 });
  const write = (content) =>
    site.mutate("posts:create", { profile_id: profiles.alice, content }, as("m-alice"));

  // Off until the owner turns it on; only the owner may.
  site.now = NINE + HOUR;
  await write("아침");
  assert.equal(weatherPosts(site).length, 0);
  assert.equal(await refusal(site.mutate("weather:setEnabled", { on: true }, as("m-alice"))), "not_owner");

  // Before 09:00 nothing; turned on at 08:00, the first call after 09:00 posts it.
  site.now = TUESDAY_8;
  await site.mutate("weather:setEnabled", { on: true }, as("m-owner"));
  await write("일찍");
  assert.equal(weatherPosts(site).length, 0);
  site.now = NINE + 90 * 60_000;
  await write("열시 반");
  const [first] = weatherPosts(site);
  assert.equal(first.username, "bot");
  assert.deepEqual([first.created_at, first.published_at], [NINE, NINE]);
  // A code block: the title, by day, by night, then the snow and warnings.
  const lines = first.content.split("\n");
  assert.equal(lines.length, 6);
  assert.deepEqual([lines[0], lines[1], lines[5]], ["```", "[오늘의 날씨]", "```"]);
  assert.match(lines[2], /^낮\s-?\d+°C\(체감\s-?\d+°C\) · /);
  assert.match(lines[3], /^밤\s-?\d+°C\(체감\s-?\d+°C\) · /);
  assert.match(lines[4], /^(적설|쌓인\s눈|발목까지)/);

  // Once a day, however it is asked.
  await site.mutate("weather:settle", null, as("m-bob"));
  await write("또");
  assert.equal(weatherPosts(site).length, 1);
  // The timeline shows it where 09:00 falls: under the 10:00 post, over the 08:00 one.
  const timeline = await site.query("posts:list", { profile_id: profiles.alice }, as("m-alice"));
  const at = timeline.data.findIndex((p) => p.id === first.id);
  assert.deepEqual([timeline.data[at - 1].content, timeline.data[at + 1].content], ["아침", "일찍"]);

  // The next morning, opening the timeline posts it (any member).
  site.now = NINE + DAY + 5 * 60_000;
  await site.mutate("weather:settle", null, as("m-bob"));
  assert.equal(weatherPosts(site).length, 2);
  const status = await site.query("weather:status", null, as("m-owner"));
  assert.deepEqual([status.on, status.last.day], [true, "2026-12-16"]);
  assert.equal(status.last.text, weatherPosts(site)[1].content);

  // Off: no more.
  await site.mutate("weather:setEnabled", { on: false }, as("m-owner"));
  site.now += DAY;
  await site.mutate("weather:settle", null, as("m-bob"));
  assert.equal(weatherPosts(site).length, 2);
  // Turned on after 09:00, today's goes up at once.
  await site.mutate("weather:setEnabled", { on: true }, as("m-owner"));
  assert.equal(weatherPosts(site).length, 3);
});

test("the forecast keeps to the world's rules, and each day follows on from the last", () => {
  const rain = ["진눈깨비", "어는비", "이슬비", "비"];
  const nightSkies = ["별이 총총", "달 밝음", "달무리", "오로라"];
  let previous = null;
  const seen = new Set();
  for (let i = 0; i < 5000; i++) {
    const f = forecast(previous);
    const { day, night } = f;
    seen.add(f.event);
    // Temperatures: within the range, the night colder, a day at most 3 from the last.
    assert.ok(f.baseDay >= -8 && f.baseDay <= 6, `base ${f.baseDay}`);
    if (previous) assert.ok(Math.abs(f.baseDay - previous.baseDay) <= 3);
    const shift = f.event === "한파" ? -5 : f.event === "포근" ? 4 : 0;
    assert.equal(day.temp, f.baseDay + shift);
    assert.ok(night.temp < day.temp);
    assert.ok(night.temp >= -21 && night.temp <= 3, `night ${night.temp}`);
    // The sky moves a step at a time.
    if (previous) assert.ok(Math.abs(day.cloud - previous.night.cloud) <= 1);
    assert.ok(Math.abs(night.cloud - day.cloud) <= 1);
    for (const [h, isNight] of [[day, false], [night, true]]) {
      for (const shown of [h.sky, h.fallText, h.windText]) seen.add(shown);
      seen.add(h.fall).add(h.wind);
      assert.ok(FALLS.includes(h.fall) && WINDS.includes(h.wind));
      assert.ok(h.feels <= h.temp);
      // What falls, from what sky, at what temperature.
      if (h.cloud <= 2) assert.ok(["눈·비 없음", "다이아몬드 더스트"].includes(h.fall), h.fall);
      if (h.fall === "다이아몬드 더스트") assert.ok(h.cloud <= 1 && h.temp <= -10);
      if (h.fall === "눈발 날림") assert.ok(h.cloud === 3 && h.temp <= 0);
      if (h.fall === "비" || h.fall === "이슬비") assert.ok(h.temp >= 1, `rain at ${h.temp}`);
      if (h.fall === "진눈깨비") assert.ok(h.temp >= -1 && h.temp <= 2, `sleet at ${h.temp}`);
      if (h.fall === "어는비") assert.equal(h.temp, -1);
      if (SNOWING.includes(h.fall)) assert.ok(h.temp <= -2, `snow at ${h.temp}`);
      if (h.fall === "폭설" || h.fall === "함박눈") assert.ok(h.cloud >= 4);
      // The sky as shown: fog only when still and dry; stars, moon and aurora only on a clear night.
      if (h.sky.includes("안개")) assert.ok(CALM.includes(h.wind) && h.fall === "눈·비 없음");
      if (nightSkies.includes(h.sky)) assert.ok(isNight && h.cloud <= 1);
      if (!h.sky.includes("안개") && !nightSkies.includes(h.sky)) assert.equal(h.sky, CLOUDS[h.cloud]);
      // The wind: a blizzard only in snow, a biting wind only when it feels -15 or colder.
      if (h.wind === "눈보라") assert.ok(SNOWING.includes(h.fall));
      if (h.wind === "칼바람") assert.ok(h.feels <= -15);
      if (h.wind === "찬 바람") assert.ok(h.temp <= -3);
      if (CALM.includes(h.wind)) assert.equal(h.windText, h.wind);
      assert.ok(h.fallText.includes(h.fall));
    }
    assert.ok(f.snowCm >= 0);
    const warn = (w) => f.warnings.includes(w);
    const both = [day, night];
    assert.equal(warn("집 들어오기 전 눈을 털 것"), both.some((h) => SNOWING.includes(h.fall)));
    assert.equal(warn("우산 챙길 것"), both.some((h) => h.fall === "비" || h.fall === "이슬비"));
    assert.equal(warn("동파 주의"), night.temp <= -12);
    assert.equal(warn("지붕 눈 쌓임 주의"), f.snowCm >= 20);
    assert.equal(warn("고드름 주의"), previous?.event === "포근" && night.temp < 0);
    if (both.some((h) => rain.includes(h.fall))) assert.ok(warn("빙판길 주의") || night.temp >= 0);
    // The post: a code block, each item whole.
    const text = weatherText(f);
    assert.match(text, /^```\n\[오늘의 날씨\]\n낮\s/);
    assert.ok(text.endsWith("\n```"));
    previous = f;
  }
  // Every kind of weather turns up over time, the rare ones too.
  for (const kind of [...FALLS, ...WINDS, "한파", "포근", "오로라", "별이 총총", "달무리", "짙은 안개", "옅은 안개", ...CLOUDS])
    assert.ok(seen.has(kind), kind);
  assert.ok([...seen].some((s) => typeof s === "string" && /^(북|북서|서|동|남)풍 /.test(s)), "a wind with its direction");
  assert.ok([...seen].some((s) => typeof s === "string" && / 뒤 그침$/.test(s)), "a fall that stops");
});

test("the old weather card goes when the daily post comes", async () => {
  const { site } = await community({ pending: "0031" });
  const [{ id: bot }] = site.rows("SELECT id FROM profiles LIMIT 1");
  site.run(
    `INSERT INTO posts (id, content, author_id, created_by, published_at, pinned_at, created_at, updated_at)
     VALUES ('card', '[오늘의 날씨](/weather)', ?, 'm-owner', 1, 1, 1, 1)`,
    bot,
  );
  site.migrate();
  const [card] = site.rows("SELECT deleted_at, pinned_at FROM posts WHERE id = 'card'");
  assert.ok(card.deleted_at > 0);
  assert.equal(card.pinned_at, null);
});
