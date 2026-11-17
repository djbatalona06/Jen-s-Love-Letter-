-- Our Book: letters, bucket, map. Every row someone adds records who added it.
CREATE TABLE letters (
  day INTEGER PRIMARY KEY CHECK (day BETWEEN 1 AND 24),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  opened INTEGER NOT NULL DEFAULT 0,
  opened_at TEXT,
  opened_by TEXT
);
INSERT INTO letters (day, title, body) VALUES
 (1,'Ember','[Letter for Dec 1: Ember]'),(2,'Quiet','[Letter for Dec 2: Quiet]'),
 (3,'Pockets','[Letter for Dec 3: Pockets]'),(4,'Table','[Letter for Dec 4: Table]'),
 (5,'Laughter','[Letter for Dec 5: Laughter]'),(6,'Detour','[Letter for Dec 6: Detour]'),
 (7,'Softness','[Letter for Dec 7: Softness]'),(8,'Warmth','[Letter for Dec 8: Warmth]'),
 (9,'Rhythm','[Letter for Dec 9: Rhythm]'),(10,'Rain','[Letter for Dec 10: Rain]'),
 (11,'Wishes','[Letter for Dec 11: Wishes]'),(12,'Halfway','[Letter for Dec 12: Halfway]'),
 (13,'Notice','[Letter for Dec 13: Notice]'),(14,'Mending','[Letter for Dec 14: Mending]'),
 (15,'Windows','[Letter for Dec 15: Windows]'),(16,'Stories','[Letter for Dec 16: Stories]'),
 (17,'Unplanned','[Letter for Dec 17: Unplanned]'),(18,'Everyday','[Letter for Dec 18: Everyday]'),
 (19,'Rest','[Letter for Dec 19: Rest]'),(20,'Elsewhere','[Letter for Dec 20: Elsewhere]'),
 (21,'Solstice','[Letter for Dec 21: Solstice]'),(22,'Anticipation','[Letter for Dec 22: Anticipation]'),
 (23,'Keepsakes','[Letter for Dec 23: Keepsakes]'),(24,'Home','[Letter for Dec 24: Home]');

CREATE TABLE bucket (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL CHECK (category IN ('ideas','places','dates','goals')),
  done INTEGER NOT NULL DEFAULT 0,
  author TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- One shared map. Exactly one pin row (id = 1); members are the people who joined.
CREATE TABLE map_pin (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  pin TEXT NOT NULL CHECK (length(pin) = 4),
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE map_members (email TEXT PRIMARY KEY, joined_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE map_shapes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  label TEXT NOT NULL DEFAULT '',
  color TEXT NOT NULL,
  points TEXT NOT NULL,           -- JSON [[lat,lng],...]
  author TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE pin_attempts (email TEXT NOT NULL, at INTEGER NOT NULL);

CREATE TABLE meta (k TEXT PRIMARY KEY, v TEXT NOT NULL);
