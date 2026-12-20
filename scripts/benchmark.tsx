// Use only in an isolated emulator build, re-exported by app/(tabs)/index.tsx.
// No synthetic rows are written to the user's database.
import { useEffect, useState } from 'react';
import { Text } from 'react-native';
import { openDatabaseSync } from 'expo-sqlite';
import player, { type Song } from '../modules/otofy-player';
import { useOtofy } from '../src/context';
import { indexCatalog } from '../src/search';

const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
function summarize(values: number[]) {
  return Math.round([...values].sort((a,b) => a-b)[Math.ceil(.95 * values.length) - 1]);
}

async function measure(sample: Song[]) {
  const db = openDatabaseSync(':memory:');
  db.execSync(`CREATE TABLE songs AS WITH RECURSIVE seq(i) AS (
    SELECT 1 UNION ALL SELECT i+1 FROM seq WHERE i<10000
  ) SELECT CAST(i AS TEXT) id, 'Запись ' || i title, 'Otofy ' || (i % 40) artist, 'Album ' || (i % 150) album FROM seq;`);
  const songs = db.getAllSync<Song>('SELECT * FROM songs');
  db.closeSync();
  const search = indexCatalog(Object.fromEntries(songs.map(s => [s.id,s])));
  const times: number[] = [], starts: number[] = [];
  for (let i=0; i<30; i++) {
    await delay(120);
    const t = performance.now();
    const ids = search(['ЗАПИСЬ 9', 'Album 10', 'otofy 2 запись', 'absent', 'Запись'][i % 5]);
    const hits = new Set(ids);
    songs.map((s, index) => ({ id: s.id, index })).filter(r => hits.has(r.id));
    times.push(performance.now()-t);
    const song = sample[i % sample.length];
    const start = performance.now();
    await new Promise<void>((resolve, reject) => {
      const listener = player.addListener('state', status => {
        if (status.id === song.id && status.playing) {
          listener.remove();
          clearTimeout(timer);
          starts.push(performance.now()-start);
          resolve();
        }
      });
      const timer = setTimeout(() => { listener.remove(); reject(new Error('timeout')); }, 5000);
      player.edit('set', 0, [song]).catch(reject);
    });
    await player.command('pause', 0);
  }
  console.log('M3RESULT', JSON.stringify({ times, starts }));
  return '10k / 30 · search p95 ' + summarize(times) + ' ms · start p95 ' + summarize(starts) + ' ms';
}
export default function Bench() {
  const { ready, songs } = useOtofy();
  const [msg, setMsg] = useState('Testing');
  useEffect(() => {
    if (ready) measure(Object.values(songs).filter(s => s.added).slice(0,2)).then(setMsg).catch(e => setMsg(String(e)));
  }, [ready,songs]);
  return <Text style={{ margin: 60, fontSize: 24, color: 'red' }}>{msg}</Text>;
}
