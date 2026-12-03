import { EventEmitter } from 'node:events';
import { TkRuntime } from './runtime.js';
import { tclScript } from './tcl.js';

/**
 * Milestone 1 public API.
 *
 *   const app = await createApp({ title: 'Hello KatenjoJS', width: 480, height: 320 });
 *   app.on('close', () => app.quit());
 */
export class App extends EventEmitter {
  #closing = false;

  constructor(runtime, options) {
    super();
    this.runtime = runtime;
    this.options = options;

    runtime.on('event', (name, data) => this.#dispatch(name, data));
    runtime.on('stderr', (t) => this.emit('log', t));
    runtime.on('exit', (code) => {
      this.emit('exit', code);
      if (this.options.exitProcessOnClose) process.exitCode = code ?? 0;
    });

    // Ctrl+C / kill on Node must also close the window.
    this.#onSignal = () => this.quit();
    process.once('SIGINT', this.#onSignal);
    process.once('SIGTERM', this.#onSignal);
  }

  #onSignal;

  static async create(runtime, options) {
    const app = new App(runtime, options);
    await app.#init();
    return app;
  }

  async #init() {
    const { title, width, height, resizable, minWidth, minHeight } = this.options;
    await this.runtime.eval(tclScript`
      wm title . ${title}
      wm geometry . ${`${width}x${height}`}
      wm resizable . ${resizable} ${resizable}
      wm minsize . ${minWidth} ${minHeight}
      wm protocol . WM_DELETE_WINDOW {katenjo::emit window:close}
      wm deiconify .
      update idletasks
    `);
  }

  #dispatch(name, data) {
    if (name === 'window:close') {
      // Developer can listen to 'close' to confirm/prevent; default: quit.
      if (this.listenerCount('close') > 0) this.emit('close', data);
      else this.quit();
      return;
    }
    this.emit(name, data);
  }

  setTitle(title) {
    return this.runtime.eval(tclScript`wm title . ${title}`);
  }

  setSize(width, height) {
    return this.runtime.eval(tclScript`wm geometry . ${`${Math.round(width)}x${Math.round(height)}`}`);
  }

  async getSize() {
    const [w, h] = (await this.runtime.eval('update idletasks; list [winfo width .] [winfo height .]'))
      .split(' ').map(Number);
    return { width: w, height: h };
  }

  async quit() {
    if (this.#closing) return;
    this.#closing = true;
    process.off('SIGINT', this.#onSignal);
    process.off('SIGTERM', this.#onSignal);
    this.emit('quit');
    await this.runtime.stop();
  }
}

const DEFAULTS = {
  title: 'KatenjoJS',
  width: 640,
  height: 480,
  minWidth: 200,
  minHeight: 150,
  resizable: true,
  exitProcessOnClose: true,
  minTkVersion: '9.0',
};

export async function createApp(options = {}) {
  const opts = { ...DEFAULTS, ...options };
  const runtime = new TkRuntime({ wish: opts.wish, minTkVersion: opts.minTkVersion });
  await runtime.start();
  try {
    return await App.create(runtime, opts);
  } catch (err) {
    await runtime.stop();
    throw err;
  }
}
