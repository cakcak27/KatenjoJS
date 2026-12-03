import { spawn } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const BOOTSTRAP = path.join(path.dirname(fileURLToPath(import.meta.url)), 'bootstrap.tcl');

const b64enc = (s) => Buffer.from(String(s), 'utf8').toString('base64');
const b64dec = (s) => Buffer.from(s ?? '', 'base64').toString('utf8');

function compareVersion(a, b) {
  const pa = String(a).split('.').map(Number);
  const pb = String(b).split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d;
  }
  return 0;
}

export class TclError extends Error {
  constructor(message, script) {
    super(message);
    this.name = 'TclError';
    this.script = script;
  }
}

/**
 * Low-level bridge to a `wish` process.
 * Events: 'event' (name, data), 'exit' (code, signal), 'stderr' (text)
 */
export class TkRuntime extends EventEmitter {
  #proc = null;
  #pending = new Map();
  #nextId = 1;
  #exited = false;

  constructor({ wish, timeoutMs = 10_000, minTkVersion = '9.0' } = {}) {
    super();
    this.wish = wish ?? process.env.KATENJO_WISH ?? null; // null = auto-detect
    this.timeoutMs = timeoutMs;
    this.minTkVersion = minTkVersion;
    this.tkVersion = null;
  }

  /** Tk 9 ships its shell as wish9.0 on most distros; plain "wish" is often 8.6. */
  static candidates() {
    return ['wish90', 'wish9', 'wish'];
  }

  async start() {
    const list = this.wish ? [this.wish] : TkRuntime.candidates();
    const errors = [];
    for (const bin of list) {
      try {
        await this.#spawn(bin);
        if (compareVersion(this.tkVersion, this.minTkVersion) < 0) {
          errors.push(`${bin}: Tk ${this.tkVersion} < ${this.minTkVersion}`);
          await this.stop();
          this.#exited = false;
          continue;
        }
        this.wish = bin;
        return;
      } catch (err) {
        errors.push(`${bin}: ${err.message}`);
      }
    }
    throw new Error(
      `No usable Tcl/Tk >= ${this.minTkVersion} found. Install Tk 9 or set KATENJO_WISH.\n  ` +
      errors.join('\n  '),
    );
  }

  get running() {
    return this.#proc !== null && !this.#exited;
  }

  #spawn(bin) {
    return new Promise((resolve, reject) => {
      let proc;
      try {
        proc = spawn(bin, [BOOTSTRAP], { stdio: ['pipe', 'pipe', 'pipe'] });
      } catch (err) {
        reject(err);
        return;
      }
      this.#proc = proc;
      let ready = false;

      proc.once('error', (err) => {
        if (!ready) {
          reject(err.code === 'ENOENT' ? new Error('not found') : err);
        }
      });

      proc.stderr.setEncoding('utf8');
      proc.stderr.on('data', (t) => this.emit('stderr', t));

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
        for (const { reject: rej, timer } of this.#pending.values()) {
          clearTimeout(timer);
          rej(err);
        }
        this.#pending.clear();
        if (!ready) reject(err);
        this.emit('exit', code, signal);
      });
    });
  }

  #onLine(line) {
    const parts = line.split(' ');
    if (parts[0] === 'R') {
      const [, idStr, status, payload] = parts;
      const entry = this.#pending.get(Number(idStr));
      if (!entry) return;
      this.#pending.delete(Number(idStr));
      clearTimeout(entry.timer);
      const text = b64dec(payload);
      status === 'ok' ? entry.resolve(text) : entry.reject(new TclError(text, entry.script));
    } else if (parts[0] === 'E') {
      this.emit('event', b64dec(parts[1]), b64dec(parts[2]));
    } else {
      this.emit('stderr', `[katenjo] unknown line from Tk: ${line}\n`);
    }
  }

  /** Evaluate a Tcl script; resolves with its string result. */
  eval(script) {
    if (!this.running) return Promise.reject(new Error('Tk runtime is not running'));
    const id = this.#nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.#pending.delete(id);
        reject(new TclError(`Timeout after ${this.timeoutMs}ms`, script));
      }, this.timeoutMs);
      this.#pending.set(id, { resolve, reject, timer, script });
      this.#proc.stdin.write(`C ${id} ${b64enc(script)}\n`);
    });
  }

  /** Graceful shutdown, then force kill if Tk does not exit in time. */
  async stop(graceMs = 2000) {
    if (!this.running) return;
    const proc = this.#proc;
    const exited = new Promise((r) => proc.once('exit', r));
    this.eval('after idle exit').catch(() => {});
    proc.stdin.end();
    const timer = setTimeout(() => proc.kill('SIGKILL'), graceMs);
    await exited;
    clearTimeout(timer);
  }
}
