import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import type { ZodType } from "zod";
import { completeJson } from "../llm/json.js";
import type { LlmClient } from "../llm/client.js";

export interface AgentContext {
  llm?: LlmClient;
  dryRun: boolean;
  runDir: string;
  /** Open Chromium on screen instead of headless. */
  headed?: boolean;
}

export async function writePrompt(
  runDir: string,
  name: string,
  system: string,
  user: string,
): Promise<void> {
  const dir = path.join(runDir, "prompts");
  await mkdir(dir, { recursive: true });
  const body = `# ${name}\n\n## System\n\n${system}\n\n## User\n\n${user}\n`;
  await writeFile(path.join(dir, `${name}.md`), body, "utf8");
}

export async function runStructured<T>(options: {
  name: string;
  schema: ZodType<T>;
  system: string;
  user: string;
  ctx: AgentContext;
}): Promise<T | undefined> {
  await writePrompt(options.ctx.runDir, options.name, options.system, options.user);
  if (options.ctx.dryRun) return undefined;
  if (!options.ctx.llm) {
    throw new Error(`No model client is configured for the ${options.name} agent.`);
  }
  return completeJson(
    options.ctx.llm,
    { system: options.system, user: options.user },
    options.schema,
  );
}
