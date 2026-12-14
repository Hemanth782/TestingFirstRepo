import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { repoRoot } from "../../config.js";
import {
  ExecutionResult,
  HealingProposal,
  type WorkflowState,
} from "../../contracts/workflow.js";
import { runStructured, type AgentContext } from "../structured.js";
import { HEALING_SYSTEM, healingUser } from "./prompt.js";

const SOURCE_ROOTS = ["tests/pages", "tests/generated", "tests/smoke"];

export async function runHealingAgent(state: WorkflowState, ctx: AgentContext) {
  if (!state.execution && !ctx.dryRun) {
    throw new Error("Healing requires an execution result.");
  }
  const execution = state.execution ?? dryRunEvidence(state);
  const sources = ctx.dryRun ? "" : await readTestSources();
  return runStructured({
    name: "healing",
    schema: HealingProposal,
    system: HEALING_SYSTEM,
    user: healingUser(state.story, execution, sources),
    ctx,
  });
}

async function readTestSources(): Promise<string> {
  const chunks: string[] = [];
  for (const root of SOURCE_ROOTS) {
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
      const text = await readFile(path.join(dir, name), "utf8");
      chunks.push(`--- ${relative}\n${text.slice(0, 6000)}`);
    }
  }
  return chunks.join("\n\n");
}

function dryRunEvidence(state: WorkflowState): ExecutionResult {
  return {
    storyId: state.story.id,
    command: "npx playwright test",
    status: "failed",
    startedAt: state.createdAt,
    finishedAt: state.updatedAt,
    stats: { total: 0, passed: 0, failed: 0, skipped: 0 },
    failures: [
      {
        title: "dry-run",
        message:
          "No Playwright failure is available in a dry run. A live run passes the spec title and error message here.",
      },
    ],
  };
}
