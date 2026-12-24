-- The hidden achievement "메리 크리스마스" (modules/achievements.ts): coming
-- by on Christmas Day itself. Its one tier gives this badge, its title.
INSERT INTO badges (id, name, emoji, description, created_at, updated_at, achievement)
VALUES ('01900000-0000-7000-8000-000000001225', '메리 크리스마스', '✦',
  '업적 「메리 크리스마스」', 0, 0, 'christmas')
ON CONFLICT (id) DO NOTHING;
