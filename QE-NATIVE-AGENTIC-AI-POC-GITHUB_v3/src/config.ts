import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const srcDir = path.dirname(fileURLToPath(import.meta.url));

export function repoRoot(): string {
  return path.resolve(srcDir, "..");
}

export const DEMO_TARGET = {
  name: "Swag Labs",
  baseUrl: "https://www.saucedemo.com",
  scenario: "login",
} as const;

export async function loadLocalEnv(): Promise<void> {
  const file = path.join(repoRoot(), ".env");
  if (!existsSync(file)) return;

  const text = await readFile(file, "utf8");
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
}
