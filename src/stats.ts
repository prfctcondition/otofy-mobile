export type Listening = {trackId:string;time:number;ms:number};
export function summarize(rows:Listening[],artist:(id:string)=>string) {
  const hours=Array<number>(24).fill(0);
  const days=new Map<string,number>();
  const tracks=new Map<string,number>();
  const artists=new Map<string,number>();
  let total=0,plays=0;
  for(const {trackId,time,ms} of rows){
    const d=new Date(time);
    const key=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
    const name=artist(trackId);
    total+=ms;
    hours[d.getHours()]+=ms;
    days.set(key,(days.get(key)||0)+ms);
    if(!ms){
      plays++;
      tracks.set(trackId,(tracks.get(trackId)||0)+1);
      if(name) artists.set(name,(artists.get(name)||0)+1);
    }
  }
  const top=(map:Map<string,number>)=>[...map].sort((a,b)=>b[1]-a[1]).slice(0,10);
  return {total,plays,hours,days:[...days].sort(([a],[b])=>a.localeCompare(b)),
    peak:hours.indexOf(Math.max(...hours)),tracks:top(tracks),artists:top(artists)};
}
