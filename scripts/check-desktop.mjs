// Run from the mobile repository with the local desktop checkout present.
// Execute desktop serializers and importer against an in-memory repository.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import ts from 'typescript';
import { parseTransfer, codeFor, backup } from '../src/transfer.ts';

const require = createRequire(import.meta.url);
const saved = [];
const sample = [
  { title: 'Полет', artist: 'Echo', source: 'YT', sourceId: 'abcdefghijk', durationSec: 123 },
  { title: 'Sunrise', artist: 'Echo', source: 'SC', sourceId: '12345', durationSec: 142 },
  { title: 'Dawn', artist: 'Otofy', source: 'LOCAL', sourceId: 'dawn', durationSec: 16 },
];
const repo = {
  getPlaylists: () => [{ id: 'list', title: 'Desktop Mix' }],
  getPlaylistTracks: id => id === 'pl-liked' ? sample.slice(0,1) : sample,
  createPlaylist: () => ({ id: 'new' }),
  putTracks() {},
  addTrackToPlaylist(id, trackId) { if (id !== 'pl-liked') saved.push(trackId); },
};
function load(name) {
  const source = readFileSync('otofy-pc-version/src/services/' + name + '.ts','utf8');
  const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  const exports = {};
  const deps = { pako: require('pako'), '../db/repository': { repo },
    '../types': { isSystemPlaylist: () => false },
    '../store/libraryStore': { useLibraryStore: { getState: () => ({ loadLibrary() {} }) } } };
  Function('exports','require', js)(exports, key => deps[key]);
  return exports;
}
const share = load('shareCodeService');
const desktop = load('backupService');
const code = share.generateShareCode('Desktop Mix', 'PC', sample);
const payload = parseTransfer(code).playlists[0];
assert.deepEqual(payload.tracks.map(t => t.title), sample.map(t => t.title));
assert.equal(codeFor(payload.title,payload.tracks), share.generateShareCode('Desktop Mix','Otofy Mobile',sample));
assert.deepEqual(share.parseShareCode(codeFor(payload.title,payload.tracks)).tracks, sample);
const file = JSON.stringify(await desktop.exportOtofyBackup());
const data = parseTransfer(file);
const songs = Object.fromEntries(data.playlists[0].tracks.map(t => [t.sourceId, { ...t, id: t.sourceId, duration: t.durationSec*1000 }]));
const mobile = backup(songs,[{ name: payload.title, items: data.playlists[0].tracks.map(t => ({ trackId: t.sourceId })) }],['abcdefghijk']);
const parsed = desktop.parseOtofyBackupFile(mobile);
await desktop.importOtofyBackup(parsed);
assert.deepEqual(saved, ['yt-abcdefghijk','sc-12345','yt-dawn']);
mkdirSync('dist',{recursive:true});
writeFileSync('dist/Desktop.oto',file);
writeFileSync('dist/Desktop-code.txt',code);
assert.equal(parsed.likedTracks[0].sourceId, 'abcdefghijk');
if (process.argv[2]) {
  const result = desktop.parseOtofyBackupFile(readFileSync(process.argv[2],'utf8'));
  const mix = result.playlists.find(p=>p.title==='Desktop Mix');
  assert.deepEqual(mix.tracks.map(t=>t.sourceId), sample.map(t=>t.sourceId));
  console.log('Android export read by Desktop, playlist order verified');
}
console.log('Desktop v1 ↔ mobile: OTO, .oto, order and likes passed');
