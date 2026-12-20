-- A one-off: the gift 앳 meant to write for the exchange of the week of
-- 14 December 2026, which closed (Sunday 23:30) before it was written. It
-- goes in only where exactly one live profile named 앳 signed up that week
-- and left its gift empty, so it changes nothing anywhere else (another
-- community on this template has no such entry).
UPDATE gift_entries
SET content = '동그랗고 하얀, 눈덩이같은 고양이. 조금...뚱뚱한 것 같기도 하다. 가만히 놔두면 무릎 위에서 잠든다. 따끈한 곳을 좋아한다. 목줄이 걸려있는데, ''앙겔로이'' 라 적혀있다. 고양이를 안아들면 그 밑에 작은 상자가 하나 더 있는데, 투명한 오너먼트 볼이다! 내용물을 채워넣어 트리에 장식할 수 있을 듯 하다.',
  submitted_at = CAST(strftime('%s', 'now') AS INTEGER) * 1000,
  updated_at = CAST(strftime('%s', 'now') AS INTEGER) * 1000
WHERE week = '2026-12-14' AND submitted_at IS NULL
  AND profile_id IN (
    SELECT p.id FROM profiles p
    WHERE p.name = '앳' AND p.deleted_at IS NULL)
  AND (
    SELECT count(*) FROM gift_entries e JOIN profiles p ON p.id = e.profile_id
    WHERE e.week = '2026-12-14' AND e.submitted_at IS NULL
      AND p.name = '앳' AND p.deleted_at IS NULL) = 1;
