/**
 * Safe Tcl value quoting.
 *
 * Every value coming from JS MUST go through tcl() before entering a script.
 * Without it, user text like "[exec rm -rf ~]" would be executed by Tcl.
 */
export type TclValue = string | number | boolean | null | undefined;

export function tcl(value: TclValue): string {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new TypeError(`Invalid number for Tcl: ${value}`);
    return String(value);
  }
  if (typeof value === 'boolean') return value ? '1' : '0';
  if (value === null || value === undefined) return '""';
  const s = String(value)
    .replace(/[\\"$[\]]/g, '\\$&')
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r')
    .replace(/\t/g, '\\t');
  return `"${s}"`;
}

/** Tagged template: tclScript`wm title . ${title}` -> values auto-quoted. */
export function tclScript(strings: TemplateStringsArray, ...values: TclValue[]): string {
  return strings.reduce(
    (out, str, i) => out + str + (i < values.length ? tcl(values[i]) : ''),
    '',
  );
}

/** Validate a widget path / identifier we generate ourselves. */
export function assertIdent(name: string): string {
  if (!/^[A-Za-z_.][A-Za-z0-9_.:-]*$/.test(name)) {
    throw new TypeError(`Invalid Tcl identifier: ${name}`);
  }
  return name;
}
