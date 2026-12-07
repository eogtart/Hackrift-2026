let override: (() => Date) | null = null;

/** Current time. Indirected so quota logic can be exercised at arbitrary instants in tests/scripts. */
export const now = (): Date => (override ? override() : new Date());

export function setClock(fn: (() => Date) | Date | null): void {
  override = fn === null ? null : fn instanceof Date ? () => new Date(fn.getTime()) : fn;
}
