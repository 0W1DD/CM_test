-- The daily weather post (modules/weather.ts): every morning at 09:00 in
-- Korea, the community bot posts a made-up forecast of the community's
-- world, when the owner has turned it on (`daily_weather`). Each day's
-- forecast is kept, so the next one follows on from it and is posted once.
ALTER TABLE settings ADD COLUMN daily_weather INTEGER NOT NULL DEFAULT 0
  CHECK (daily_weather IN (0, 1));

CREATE TABLE weather_days (
  day TEXT PRIMARY KEY,
  post_id TEXT,
  data TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

-- The weather card it replaces goes, with its pin.
UPDATE posts SET deleted_at = CAST(strftime('%s', 'now') AS INTEGER) * 1000,
  pinned_at = NULL
WHERE content = '[오늘의 날씨](/weather)' AND deleted_at IS NULL;
