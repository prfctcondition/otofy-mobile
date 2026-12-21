// Host-only trend check. Android beta acceptance requires separate on-device samples.
import { performance } from 'node:perf_hooks';
import { indexCatalog } from '../src/search.ts';
const catalog = Object.fromEntries(Array.from({length:10000},(_,i)=>[
  String(i),{id:String(i),title:(i%2?'Night Drive ':'Летний день ')+i,
    artist:'Artist '+(i%317),album:'Album '+(i%71)}
]));
const search=indexCatalog(catalog);
for(const fuzzy of [false,true]){
  const queries=fuzzy?['Nihgt','Денб','Artits 90']:['night 901','летний день 200','Artist 90'];
  for(const query of queries) search(query,fuzzy);
  const samples=Array.from({length:30},(_,i)=>{
    const start=performance.now();
    const rows=search(queries[i%queries.length],fuzzy);
    if(!rows.length) throw Error('Empty benchmark result');
    return performance.now()-start;
  }).sort((a,b)=>a-b);
  console.log(fuzzy?'fuzzy':'literal','p95',samples[28].toFixed(2),'ms, n=30, 10000 rows, Node',process.version);
}
