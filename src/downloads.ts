export function eligible(id:string) {
  return /^(YT:[\w-]{11}|SC:\d{1,18}|LOCAL:audius-[a-zA-Z0-9]{3,24})$/.test(id);
}

export function downloadQueue<T extends {id?:string}>(rows:T[],library:Record<string,{audioId?:string}>) {
  const seen=new Set<string>();
  return rows.filter((row):row is T & {id:string}=>{
    const id=row.id;
    if (!id || !eligible(id) || library[id]?.audioId || seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

// Finishing the current file before pausing avoids partial imports.
export class DownloadBatch {
  private readonly controller = new AbortController();
  readonly signal = this.controller.signal;
  private gate?: {wait:Promise<void>; release:()=>void};

  toggle() {
    if (this.gate) {
      this.release();
      return false;
    }
    let release!:()=>void;
    const wait = new Promise<void>(resolve=>{release = resolve;});
    this.gate = {wait,release};
    return true;
  }

  private release() {
    this.gate?.release();
    this.gate = undefined;
  }

  cancel() {
    this.controller.abort();
    this.release();
  }

  async ready() {
    while (this.gate) await this.gate.wait;
    return !this.signal.aborted;
  }
}
