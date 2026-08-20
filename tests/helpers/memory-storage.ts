import type { StorageLike } from '../../app/lib/wardrobe/repository';

export class MemoryStorage implements StorageLike {
  readonly values = new Map<string, string>();
  readCount = 0;
  writeCount = 0;
  failRead = false;
  failWrite = false;
  readbackValue: string | undefined;

  constructor(initial?: Record<string, string>) {
    for (const [key, value] of Object.entries(initial ?? {})) {
      this.values.set(key, value);
    }
  }

  getItem(key: string): string | null {
    this.readCount += 1;
    if (this.failRead) throw new Error('memory read failed');
    if (this.writeCount > 0 && this.readbackValue !== undefined) {
      return this.readbackValue;
    }
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    if (this.failWrite) throw new Error('memory write failed');
    this.writeCount += 1;
    this.values.set(key, value);
  }

  peek(key: string): string | null {
    return this.values.get(key) ?? null;
  }
}
