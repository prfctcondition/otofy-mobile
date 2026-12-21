export const schema = `
CREATE TABLE tracks (
 id TEXT PRIMARY KEY NOT NULL, source TEXT NOT NULL, sourceId TEXT NOT NULL,
 title TEXT NOT NULL, artist TEXT NOT NULL, album TEXT NOT NULL, duration INTEGER NOT NULL,
 bytes INTEGER NOT NULL, uri TEXT NOT NULL, cover TEXT NOT NULL, added INTEGER NOT NULL,
 UNIQUE(source,sourceId)
);
CREATE TABLE settings (id INTEGER PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE likes (trackId TEXT PRIMARY KEY REFERENCES tracks(id), added INTEGER NOT NULL);
CREATE TABLE playlists (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, pinned INTEGER DEFAULT 0);
CREATE TABLE entries (
 id INTEGER PRIMARY KEY AUTOINCREMENT, playlistId INTEGER NOT NULL REFERENCES playlists(id) ON DELETE CASCADE,
 trackId TEXT NOT NULL REFERENCES tracks(id), position INTEGER NOT NULL, addedAt INTEGER NOT NULL
);
CREATE INDEX playlist_order ON entries(playlistId,position);
CREATE TABLE history (event TEXT PRIMARY KEY, trackId TEXT NOT NULL REFERENCES tracks(id), time INTEGER NOT NULL);
CREATE INDEX played ON history(time DESC);
PRAGMA user_version=1;
`;
export const trimHistory = 'DELETE FROM history WHERE rowid IN (SELECT rowid FROM history ORDER BY time DESC,rowid DESC LIMIT -1 OFFSET 100)';
export const recentHistory = 'SELECT trackId FROM history ORDER BY time DESC,rowid DESC LIMIT 50';

const demos = "SELECT id FROM tracks WHERE source='demo' AND id IN ('dawn','dusk')";
export const removeDemos = `
DELETE FROM likes WHERE trackId IN (${demos});
DELETE FROM history WHERE trackId IN (${demos});
DELETE FROM entries WHERE trackId IN (${demos});
DELETE FROM tracks WHERE id IN (${demos});
PRAGMA user_version=3;
`;
