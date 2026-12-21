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
