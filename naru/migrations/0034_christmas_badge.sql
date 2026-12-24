-- The Christmas badge (modules/christmas.ts): given to each profile that
-- comes by on Christmas Day 2026 from 09:00 in Korea.
INSERT INTO badges (id, name, emoji, description, created_at, updated_at)
VALUES ('01900000-0000-7000-8000-000000001225', '메리 크리스마스', '✦',
  '2026년 크리스마스에 커뮤에 들렀습니다.', 0, 0)
ON CONFLICT (id) DO NOTHING;
