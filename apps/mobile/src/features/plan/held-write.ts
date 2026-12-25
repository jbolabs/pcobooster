/** A change already shown on screen whose request waits, so it can still be taken back. */
export class HeldWrite {
  /** True once the request goes out, false when the change was taken back. */
  readonly released: Promise<boolean>;
  private readonly release: (send: boolean) => void;
  constructor() {
    const { promise, resolve } = Promise.withResolvers<boolean>();
    this.released = promise;
    this.release = resolve;
  }
  send(): void {
    this.release(true);
  }
  /** Does nothing once the request has gone out. */
  undo(): void {
    this.release(false);
  }
}
