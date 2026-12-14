import path from "node:path";
import { loadLocalEnv } from "./config.js";
import { loadState, runsRoot } from "./orchestrator/run-store.js";
import { PIPELINE } from "./orchestrator/pipeline.js";
import { runWorkflow, type RunOptions } from "./orchestrator/workflow.js";
import { runIssueReaderAgent } from "./agents/issue-reader/agent.js";
import { renderReview } from "./agents/issue-reader/review.js";
import type { WorkflowState } from "./contracts/workflow.js";

await loadLocalEnv();

const [command, ...rest] = process.argv.slice(2);

try {
  if (!command || command === "help" || command === "--help") {
    printHelp();
  } else if (command === "stages") {
    printStages();
  } else if (command === "run") {
    const options = parseRunOptions(rest);
    if (!options.dryRun) {
      throw new Error(
        "A live run uses GitHub Copilot inside VS Code. Open this folder in VS Code and run QE: Open Run Console.",
      );
    }
    const state = await runWorkflow(options);
    printState(state);
    console.log(`artifact: ${path.join(runsRoot(), state.runId, "state.json")}`);
  } else if (command === "read-issue") {
    const issue = readOption(rest, "--issue") ?? rest[0];
    if (!issue || issue.startsWith("--")) {
      throw new Error("Usage: npm run workflow -- read-issue --issue <number-or-url> [--repo owner/name] [--url <app-url>] [--fix] [--post]");
    }
    const result = await runIssueReaderAgent({
      issue,
      repo: readOption(rest, "--repo"),
      url: readOption(rest, "--url"),
      post: hasFlag(rest, "--post"),
      fix: hasFlag(rest, "--fix"),
    });
    console.log(`saved: ${path.relative(process.cwd(), result.file)}`);
    if (result.fixes.length > 0) {
      console.log(result.bodyUpdated ? "Corrected in the issue body:" : "Corrections available (run again with --fix to apply):");
      for (const fix of result.fixes) console.log(`- ${fix}`);
    }
    console.log(renderReview(result.review));
    console.log(`write-back: ${result.writeBack}`);
  } else if (command === "show") {
    const runId = readOption(rest, "--run") ?? rest[0];
    if (!runId) throw new Error("Usage: npm run workflow -- show --run <run-id>");
    printState(await loadState(runId));
  } else {
    throw new Error(`Unknown command "${command}".`);
  }
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  console.error(message);
  process.exitCode = 1;
}

function parseRunOptions(args: string[]): RunOptions {
  const story = readOption(args, "--story");
  const issue = readOption(args, "--issue");
  const dryRun = hasFlag(args, "--dry-run");
  if (!story && !issue) {
    throw new Error("Pass --story <file> or --issue <number-or-url>.");
  }
  return {
    storyPath: story,
    issue,
    dryRun,
    approveTests: hasFlag(args, "--approve-tests"),
    approveCode: hasFlag(args, "--approve-code"),
    promote: hasFlag(args, "--promote"),
  };
}

function hasFlag(args: string[], flag: string): boolean {
  return args.includes(flag);
}

function readOption(args: string[], flag: string): string | undefined {
  const index = args.indexOf(flag);
  if (index === -1) return undefined;
  const value = args[index + 1];
  if (!value || value.startsWith("--")) {
    throw new Error(`${flag} needs a value.`);
  }
  return value;
}

function printStages(): void {
  for (const step of PIPELINE) {
    console.log(`${step.stage.padEnd(14)} ${step.actor.padEnd(14)} ${step.summary}`);
  }
}

function printState(state: WorkflowState): void {
  const lines = [
    `run id:   ${state.runId}`,
    `story:    ${state.story.id} — ${state.story.title}`,
    `mode:     ${state.dryRun ? "dry-run" : "live"}`,
    `stage:    ${state.stage}`,
    `target:   ${state.story.application.name} (${state.story.application.baseUrl})`,
  ];
  if (state.testApproval) lines.push(`tests:    ${state.testApproval.status}`);
  if (state.codeApproval) lines.push(`code:     ${state.codeApproval.status}`);
  if (state.execution) lines.push(`playwright: ${state.execution.status}`);
  if (state.healing) {
    lines.push(`healing:  ${state.healing.classification} (${state.healing.confidence})`);
  }
  console.log(lines.join("\n"));
  console.log("\nAudit:");
  for (const event of state.audit) {
    console.log(`- ${event.actor} / ${event.action}: ${event.detail}`);
  }
}

function printHelp(): void {
  console.log(`QE-Native Agentic AI POC (GitHub Copilot)

The run starts in the VS Code Setup panel, not from this terminal.
Press F5, then QE: Open Run Console, leave End to end selected, and press Run end to end.

Terminal commands do not call Copilot or Playwright:
  npm run stages
  npm run dry-run
  npm run workflow -- run --story demo/stories/swag-labs-login.json --dry-run
  npm run workflow -- show --run <run-id>
  npm run workflow -- read-issue --issue <number-or-url> [--repo owner/name] [--url <app-url>] [--fix] [--post]
  npm run test:smoke

A dry run records every stage and does not call Copilot.
Generated code is written into the repo only from the VS Code panel when code is approved and promote is checked.
Healing can propose a locator fix. It cannot apply one.`);
}
