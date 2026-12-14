import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { repoRoot } from "../config.js";
import { assertSafePath } from "./promote.js";

const SEARCH_ROOTS = ["tests/pages", "tests/generated"];

/** data-test values on the Swag Labs login and inventory pages. */
export const PUBLISHED_TEST_IDS = [
  "username",
  "password",
  "login-button",
  "error",
  "inventory-container",
] as const;

export function correctLocatorSnippet(snippet: string): string {
  return snippet.replace(/getByTestId\((['"])([^'"]+)\1\)/g, (full, quote: string, id: string) => {
    const fixed = canonicalTestId(id);
    if (!fixed || fixed === id) return full;
    return `getByTestId(${quote}${fixed}${quote})`;
  });
}

export function canonicalTestId(id: string): string | undefined {
  if ((PUBLISHED_TEST_IDS as readonly string[]).includes(id)) return id;
  let best: { id: string; distance: number } | undefined;
  for (const candidate of PUBLISHED_TEST_IDS) {
    const distance = editDistance(id, candidate);
    if (!best || distance < best.distance) best = { id: candidate, distance };
  }
  if (!best || best.distance === 0 || best.distance > 2) return undefined;
  return best.id;
}

function editDistance(left: string, right: string): number {
  const row = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let i = 1; i <= left.length; i += 1) {
    let previous = row[0];
    row[0] = i;
    for (let j = 1; j <= right.length; j += 1) {
      const current = row[j];
      row[j] =
        left[i - 1] === right[j - 1]
          ? previous
          : 1 + Math.min(previous, row[j - 1], current);
      previous = current;
    }
  }
  return row[right.length];
}

export function replaceOnce(source: string, find: string, replaceWith: string): string {
  if (!find.trim() || find === replaceWith) {
    throw new Error("The locator fix must change one existing snippet.");
  }
  const count = source.split(find).length - 1;
  if (count !== 1) {
    throw new Error(`The text to replace appears ${count} times. Refusing to guess.`);
  }
  return source.replace(find, replaceWith);
}

export async function applyLocatorEdit(change: {
  file: string;
  find: string;
  replace: string;
}): Promise<{ path: string; before: string }> {
  const target = await resolveTarget(change.file, change.find);
  const before = await readFile(target.absolute, "utf8");
  const after = replaceOnce(before, change.find, change.replace);
  await writeFile(target.absolute, after.endsWith("\n") ? after : `${after}\n`, "utf8");
  return { path: target.relative, before };
}

export async function restoreFile(relative: string, before: string): Promise<void> {
  const safe = assertSafePath(relative);
  await writeFile(path.join(repoRoot(), safe), before, "utf8");
}

async function resolveTarget(file: string, find: string): Promise<{ relative: string; absolute: string }> {
  const named = await readableMatch(file, find);
  if (named) return named;
  const matches: Array<{ relative: string; absolute: string }> = [];
  for (const root of SEARCH_ROOTS) {
    const dir = path.join(repoRoot(), root);
    let names: string[] = [];
    try {
      names = await readdir(dir);
    } catch {
      continue;
    }
    for (const name of names) {
      if (!name.endsWith(".ts")) continue;
      const relative = `${root}/${name}`;
      const hit = await readableMatch(relative, find);
      if (hit) matches.push(hit);
    }
  }
  if (matches.length === 1) return matches[0];
  throw new Error(
    `Could not apply the locator fix in ${file}. The snippet must appear once under tests/pages or tests/generated.`,
  );
}

async function readableMatch(
  file: string,
  find: string,
): Promise<{ relative: string; absolute: string } | undefined> {
  let relative: string;
  try {
    relative = assertSafePath(file);
  } catch {
    return undefined;
  }
  const absolute = path.join(repoRoot(), relative);
  let source: string;
  try {
    source = await readFile(absolute, "utf8");
  } catch {
    return undefined;
  }
  if (source.split(find).length - 1 !== 1) return undefined;
  return { relative, absolute };
}
