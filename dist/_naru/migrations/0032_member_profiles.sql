-- Whether members who are not staff may make more profiles themselves
-- (profiles:create), one person playing several characters. Off by default:
-- the owner and moderators alone make them, as before.
ALTER TABLE settings ADD COLUMN member_profiles INTEGER NOT NULL DEFAULT 0
  CHECK (member_profiles IN (0, 1));
