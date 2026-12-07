import { parse } from "dotenv";

export interface ExampleEntry {
  key: string;
  value: string;
  /** Commented-out in .env.example = optional with a default; never copied into .env automatically. */
  optional: boolean;
  /** The comment line directly above the key, if any. */
  comment?: string;
}

const KEY_LINE = /^(#\s*)?([A-Z][A-Z0-9_]*)=(.*)$/;

export function parseExample(text: string): ExampleEntry[] {
  const entries: ExampleEntry[] = [];
  let lastComment: string | undefined;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    const m = KEY_LINE.exec(line);
    if (m) {
      entries.push({ key: m[2], value: m[3], optional: Boolean(m[1]), comment: lastComment });
      lastComment = undefined;
    } else if (line.startsWith("#")) {
      lastComment = line.replace(/^#\s*/, "");
    } else {
      lastComment = undefined;
    }
  }
  return entries;
}

/** Keys defined (uncommented) in an .env file, with their values. */
export const parseEnvFile = (text: string): Record<string, string> => parse(text);

/**
 * Text to append to .env for keys present in .env.example but missing from .env. Existing keys are never touched.
 * Required keys (no default) are added EMPTY with a "TODO: fill" marker; defaulted keys get the example's value.
 * Optional (commented) keys are skipped.
 */
export function buildAppend(
  entries: ExampleEntry[],
  existing: Record<string, string>,
  required: Set<string>,
): { text: string; added: string[]; todo: string[] } {
  const lines: string[] = [];
  const added: string[] = [];
  const todo: string[] = [];
  for (const e of entries) {
    if (e.optional || e.key in existing) continue;
    added.push(e.key);
    if (e.comment) lines.push(`# ${e.comment}`);
    if (required.has(e.key)) {
      todo.push(e.key);
      lines.push("# TODO: fill", `${e.key}=`);
    } else {
      lines.push(`${e.key}=${e.value}`);
    }
  }
  return { text: lines.length ? `${lines.join("\n")}\n` : "", added, todo };
}
