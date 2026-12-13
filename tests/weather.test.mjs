import assert from "node:assert/strict";
import test from "node:test";
import { forecast, weatherText } from "../dist/_naru/modules/weather.js";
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
     WHERE po.content LIKE '[오늘의 날씨]%' AND po.deleted_at IS NULL ORDER BY po.created_at`,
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
  const lines = first.content.split("  \n");
  assert.equal(lines.length, 4);
  assert.equal(lines[0], "[오늘의 날씨]");
  assert.match(lines[1], /^낮\s-?\d+°C\(체감\s-?\d+°C\) · /);
  assert.match(lines[2], /^밤\s-?\d+°C\(체감\s-?\d+°C\) · /);
  assert.match(lines[3], /^적설\s/);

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
  const order = ["맑음", "구름 조금", "구름 많음", "흐림"];
  const snowing = ["눈 조금", "눈", "함박눈", "폭설"];
  let previous = null;
  const seen = new Set();
  for (let i = 0; i < 2000; i++) {
    const f = forecast(previous);
    const { day, night } = f;
    assert.ok(day.temp >= -3 && day.temp <= 4, `day ${day.temp}`);
    assert.ok(night.temp >= -10 && night.temp <= -2, `night ${night.temp}`);
    assert.ok(night.temp < day.temp);
    if (previous) assert.ok(Math.abs(day.temp - previous.day.temp) <= 2);
    if (previous) assert.ok(Math.abs(order.indexOf(day.sky) - order.indexOf(previous.night.sky)) <= 1);
    assert.ok(Math.abs(order.indexOf(night.sky) - order.indexOf(day.sky)) <= 1);
    for (const h of [day, night]) {
      seen.add(h.fall).add(h.wind);
      assert.ok(h.feels <= h.temp);
      if (h.sky === "맑음" || h.sky === "구름 조금") assert.equal(h.fall, "눈·비 없음");
      if (h.fall === "비") assert.ok(h.temp >= 1, `rain at ${h.temp}`);
      if (h.fall === "진눈깨비") assert.ok(h.temp >= -1 && h.temp <= 2, `sleet at ${h.temp}`);
      if (snowing.includes(h.fall)) assert.ok(h.temp < 0, `snow at ${h.temp}`);
      if (h.fall === "폭설" || h.fall === "함박눈") assert.equal(h.sky, "흐림");
      if (h.wind === "눈보라") assert.ok(snowing.includes(h.fall));
    }
    assert.ok(f.snowCm >= 0);
    if ([day, night].some((h) => snowing.includes(h.fall)))
      assert.ok(f.warnings.includes("집 들어오기 전 눈을 털 것"));
    if ([day, night].some((h) => h.wind === "바람 강함" || h.wind === "눈보라"))
      assert.ok(f.warnings.includes("바람 주의"));
    if (i === 0) assert.match(weatherText(f), /^\[오늘의 날씨\] {2}\n낮\s/);
    previous = f;
  }
  // Every kind of weather turns up over time.
  for (const kind of ["눈·비 없음", "눈 조금", "눈", "함박눈", "폭설", "진눈깨비", "비", "바람 없음", "바람 약함", "바람 조금 강함", "바람 강함", "눈보라"])
    assert.ok(seen.has(kind), kind);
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
