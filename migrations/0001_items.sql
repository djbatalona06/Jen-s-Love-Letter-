-- Sync storage: one row per item per book. Everything readable is encrypted in the browser
-- before it gets here; `book` and `key` are hashes, `blob` is AES-GCM ciphertext.
CREATE TABLE IF NOT EXISTS items (
  book TEXT NOT NULL,
  key  TEXT NOT NULL,
  u    INTEGER NOT NULL,
  rev  INTEGER NOT NULL,
  blob TEXT NOT NULL,
  PRIMARY KEY (book, key)
);
CREATE INDEX IF NOT EXISTS items_rev ON items (book, rev);
