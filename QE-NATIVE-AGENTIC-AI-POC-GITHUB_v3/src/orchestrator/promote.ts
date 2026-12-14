import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { repoRoot } from "../config.js";
import type { AutomationPackage } from "../contracts/workflow.js";

const ALLOWED_PREFIXES = ["tests/generated/", "tests/pages/"];

export async function promotePackage(pkg: AutomationPackage, runDir: string): Promise<string[]> {
  const written: string[] = [];
  for (const file of pkg.files) {
    const relative = assertSafePath(file.path);
    const destination = path.join(repoRoot(), relative);
    await mkdir(path.dirname(destination), { recursive: true });
    await writeFile(destination, file.content.endsWith("\n") ? file.content : `${file.content}\n`, "utf8");
    written.push(relative);
  }
  await writeFile(
    path.join(runDir, "promoted-files.json"),
    `${JSON.stringify(written, null, 2)}\n`,
    "utf8",
  );
  return written;
}

export function assertSafePath(filePath: string): string {
  const normalized = filePath.replace(/\\/g, "/").replace(/^\.\//, "");
  if (path.isAbsolute(filePath) || normalized.split("/").includes("..")) {
    throw new Error(`Refusing to write outside the project: ${filePath}`);
  }
  if (!ALLOWED_PREFIXES.some((prefix) => normalized.startsWith(prefix))) {
    throw new Error(
      `Refusing to write ${filePath}. Generated files must stay under tests/generated or tests/pages.`,
    );
  }
  return normalized;
}
