import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { wishCandidates, tkInstallHint } from './resolve-tk.ts';

// bootstrap.tcl lives in src/; dist/ is one level deeper in the published package layout.
const HERE = path.dirname(fileURLToPath(import.meta.url));
const BOOTSTRAP = path.join(HERE, '..', 'src', 'bootstrap.tcl');

const b64enc = (s: string): string => Buffer.from(s, 'utf8').toString('base64');
const b64dec = (s: string | undefined): string => Buffer.from(s ?? '', 'base64').toString('utf8');

function compareVersion(a: string, b: string): number {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return d;
  }
  return 0;
}

export class TclError extends Error {
  readonly script: string;
  constructor(message: string, script: string) {
    super(message);
    this.name = 'TclError';
    this.script = script;
  }
}

export interface TkRuntimeOptions {
  /** Explicit wish binary. Default: KATENJO_WISH → bundled package → system. */
  wish?: string | null;
  timeoutMs?: number;
  minTkVersion?: string;
}

export interface TkRuntimeEvents {
  event: [name: string, data: string];
  exit: [code: number | null, signal: NodeJS.Signals | null];
  stderr: [text: string];
}

interface Pending {
  resolve: (value: string) => void;
  reject: (err: Error) => void;
  timer: NodeJS.Timeout;
  script: string;
}

/** Low-level bridge to a `wish` process. */
export class TkRuntime extends EventEmitter<TkRuntimeEvents> {
  #proc: ChildProcessWithoutNullStreams | null = null;
  #pending = new Map<number, Pending>();
  #nextId = 1;
  #exited = false;

  wish: string | null;
  readonly timeoutMs: number;
  readonly minTkVersion: string;
  tkVersion: string | null = null;

  constructor({ wish = null, timeoutMs = 10_000, minTkVersion = '9.0' }: TkRuntimeOptions = {}) {
    super();
    this.wish = wish;
    this.timeoutMs = timeoutMs;
    this.minTkVersion = minTkVersion;
  }

  get running(): boolean {
    return this.#proc !== null && !this.#exited;
  }

  async start(): Promise<void> {
    const errors: string[] = [];
    for (const bin of wishCandidates(this.wish)) {
      try {
        await this.#spawn(bin);
      } catch (err) {
        errors.push(`${bin}: ${(err as Error).message}`);
        continue;
      }
      if (compareVersion(this.tkVersion ?? '0', this.minTkVersion) < 0) {
        errors.push(`${bin}: Tk ${this.tkVersion} < ${this.minTkVersion}`);
        await this.stop();
        this.#proc = null;
        this.#exited = false;
        continue;
      }
      this.wish = bin;
      return;
    }
    throw new Error(
      `No usable Tcl/Tk >= ${this.minTkVersion} found.\n  ${errors.join('\n  ')}\n${tkInstallHint()}`,
    );
  }

  #spawn(bin: string): Promise<void> {
    return new Promise((resolve, reject) => {
      let proc: ChildProcessWithoutNullStreams;
      try {
        proc = spawn(bin, [BOOTSTRAP], { stdio: ['pipe', 'pipe', 'pipe'] });
      } catch (err) {
        reject(err as Error);
        return;
      }
      this.#proc = proc;
      this.#exited = false;
      let ready = false;

      proc.once('error', (err: NodeJS.ErrnoException) => {
        if (!ready) reject(err.code === 'ENOENT' ? new Error('not found') : err);
      });

      proc.stderr.setEncoding('utf8');
      proc.stderr.on('data', (t: string) => this.emit('stderr', t));

      createInterface({ input: proc.stdout }).on('line', (line) => {
        if (!ready && line.startsWith('READY')) {
          ready = true;
          this.tkVersion = line.split(' ')[1] ?? '0';
          resolve();
          return;
        }
        this.#onLine(line);
      });

      proc.once('exit', (code, signal) => {
        this.#exited = true;
        const err = new Error(`Tk process exited (code=${code}, signal=${signal})`);
        for (const p of this.#pending.values()) {
          clearTimeout(p.timer);
          p.reject(err);
        }
        this.#pending.clear();
        if (!ready) reject(err);
        this.emit('exit', code, signal);
      });
    });
  }

  #onLine(line: string): void {
    const parts = line.split(' ');
    if (parts[0] === 'R') {
      const [, idStr, status, payload] = parts;
      const id = Number(idStr);
      const entry = this.#pending.get(id);
      if (!entry) return;
      this.#pending.delete(id);
      clearTimeout(entry.timer);
      const text = b64dec(payload);
      if (status === 'ok') entry.resolve(text);
      else entry.reject(new TclError(text, entry.script));
    } else if (parts[0] === 'E') {
      this.emit('event', b64dec(parts[1]), b64dec(parts[2]));
    } else {
      this.emit('stderr', `[katenjo] unknown line from Tk: ${line}\n`);
    }
  }

  /** Evaluate a Tcl script; resolves with its string result. */
  eval(script: string): Promise<string> {
    const proc = this.#proc;
    if (!proc || !this.running) return Promise.reject(new Error('Tk runtime is not running'));
    const id = this.#nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.#pending.delete(id);
        reject(new TclError(`Timeout after ${this.timeoutMs}ms`, script));
      }, this.timeoutMs);
      this.#pending.set(id, { resolve, reject, timer, script });
      proc.stdin.write(`C ${id} ${b64enc(script)}\n`);
    });
  }

  /** Graceful shutdown, then force kill if Tk does not exit in time. */
  async stop(graceMs = 2000): Promise<void> {
    const proc = this.#proc;
    if (!proc || !this.running) return;
    const exited = new Promise((r) => proc.once('exit', r));
    this.eval('after idle exit').catch(() => {});
    proc.stdin.end();
    const timer = setTimeout(() => proc.kill('SIGKILL'), graceMs);
    await exited;
    clearTimeout(timer);
  }
}
