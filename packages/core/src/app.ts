import { EventEmitter } from 'node:events';
import { TkRuntime } from './runtime.ts';
import { tclScript } from './tcl.ts';

export interface AppOptions {
  title?: string;
  width?: number;
  height?: number;
  minWidth?: number;
  minHeight?: number;
  resizable?: boolean;
  /** Set process.exitCode when the Tk process exits. */
  exitProcessOnClose?: boolean;
  /** Explicit wish binary; default resolves bundled Tk 9 automatically. */
  wish?: string | null;
  minTkVersion?: string;
}

export interface AppEvents {
  close: [data: string];
  quit: [];
  exit: [code: number | null];
  log: [text: string];
  [custom: string]: unknown[];
}

const DEFAULTS: Required<Omit<AppOptions, 'wish'>> & Pick<AppOptions, 'wish'> = {
  title: 'KatenjoJS',
  width: 640,
  height: 480,
  minWidth: 200,
  minHeight: 150,
  resizable: true,
  exitProcessOnClose: true,
  wish: null,
  minTkVersion: '9.0',
};

type ResolvedOptions = typeof DEFAULTS;

export class App extends EventEmitter<AppEvents> {
  readonly runtime: TkRuntime;
  readonly options: ResolvedOptions;
  #closing = false;
  readonly #onSignal = (): void => void this.quit();

  private constructor(runtime: TkRuntime, options: ResolvedOptions) {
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
    process.once('SIGINT', this.#onSignal);
    process.once('SIGTERM', this.#onSignal);
  }

  /** @internal use createApp() */
  static async create(runtime: TkRuntime, options: ResolvedOptions): Promise<App> {
    const app = new App(runtime, options);
    await app.#init();
    return app;
  }

  async #init(): Promise<void> {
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

  #dispatch(name: string, data: string): void {
    if (name === 'window:close') {
      // Listen to 'close' to confirm/prevent; default: quit.
      if (this.listenerCount('close') > 0) this.emit('close', data);
      else void this.quit();
      return;
    }
    this.emit(name, data);
  }

  setTitle(title: string): Promise<string> {
    return this.runtime.eval(tclScript`wm title . ${title}`);
  }

  setSize(width: number, height: number): Promise<string> {
    return this.runtime.eval(tclScript`wm geometry . ${`${Math.round(width)}x${Math.round(height)}`}`);
  }

  async getSize(): Promise<{ width: number; height: number }> {
    const [width, height] = (
      await this.runtime.eval('update idletasks; list [winfo width .] [winfo height .]')
    ).split(' ').map(Number);
    return { width: width ?? 0, height: height ?? 0 };
  }

  async quit(): Promise<void> {
    if (this.#closing) return;
    this.#closing = true;
    process.off('SIGINT', this.#onSignal);
    process.off('SIGTERM', this.#onSignal);
    this.emit('quit');
    await this.runtime.stop();
  }
}

export async function createApp(options: AppOptions = {}): Promise<App> {
  const opts: ResolvedOptions = { ...DEFAULTS, ...options };
  const runtime = new TkRuntime({ wish: opts.wish, minTkVersion: opts.minTkVersion });
  await runtime.start();
  try {
    return await App.create(runtime, opts);
  } catch (err) {
    await runtime.stop();
    throw err;
  }
}
