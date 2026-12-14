import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { runAutomationAgent } from "../agents/automation/agent.js";
import { runExecutionAgent } from "../agents/execution/agent.js";
import { runHealingAgent } from "../agents/healing/agent.js";
import { runRequirementAgent } from "../agents/requirement/agent.js";
import type { AgentContext } from "../agents/structured.js";
import { runTestDesignAgent } from "../agents/test-design/agent.js";
import { repoRoot } from "../config.js";
import {
  StoryInput,
  toCucumberFeature,
  type ApprovalGate,
  type WorkflowState,
} from "../contracts/workflow.js";
import type { LlmClient } from "../llm/client.js";
import { loadGithubIssue } from "../adapters/github/issue-adapter.js";
import { applyLocatorEdit, correctLocatorSnippet, restoreFile } from "./heal-apply.js";
import { promotePackage } from "./promote.js";
import { audit, createRunDir, makeRunId, runsRoot, saveState } from "./run-store.js";

export interface RunOptions {
  storyPath?: string;
  issue?: string;
  dryRun: boolean;
  approveTests: boolean;
  approveCode: boolean;
  promote: boolean;
  /** Who recorded an approval. The CLI leaves this unset. The VS Code console sends "vscode". */
  decidedBy?: string;
  /** GitHub Copilot client. Required for a live run. The VS Code extension supplies it. */
  llm?: LlmClient;
  runsRoot?: string;
  /** Stop once this agent has finished. Omit it to walk the whole pipeline. */
  stopAfter?: "requirement" | "test-design" | "automation" | "execution" | "healing";
  /** Run the Playwright suite only. Copilot is not called. */
  playwrightOnly?: boolean;
  /** Open the browser window while Playwright runs. */
  headed?: boolean;
}

export async function runWorkflow(options: RunOptions): Promise<WorkflowState> {
  if (!options.dryRun && !options.llm && !options.playwrightOnly) {
    throw new Error(
      "A live run needs GitHub Copilot. Open this folder in VS Code, sign in to Copilot, and run the command QE: Open Run Console.",
    );
  }
  const llm = options.dryRun ? undefined : options.llm;
  const story = await loadStory(options);
  const runId = makeRunId();
  const root = options.runsRoot ?? runsRoot();
  const runDir = await createRunDir(runId, root);
  const now = new Date().toISOString();
  const ctx: AgentContext = { dryRun: options.dryRun, runDir, llm, headed: options.headed === true };

  let state: WorkflowState = {
    runId,
    createdAt: now,
    updatedAt: now,
    stage: "intake",
    dryRun: options.dryRun,
    story,
    audit: [],
  };

  try {
    return await execute(options, state, ctx, runDir);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    try {
      state = audit(state, "orchestrator", "error", message);
      await saveState(runDir, state);
    } catch {
      // The original error is the one the caller needs.
    }
    throw error;
  }
}

async function execute(
  options: RunOptions,
  state: WorkflowState,
  ctx: AgentContext,
  runDir: string,
): Promise<WorkflowState> {
  state = audit(
    state,
    "orchestrator",
    "intake",
    `Loaded ${state.story.id} from ${state.story.source}.`,
    { stage: "intake" },
  );

  if (options.playwrightOnly) {
    const execution = await runExecutionAgent(state, { ...ctx, dryRun: false });
    state = audit(
      state,
      "execution",
      execution?.status ?? "blocked",
      `${execution?.command ?? "npx playwright test"} → ${execution?.status ?? "blocked"}.`,
      { stage: "execution", execution },
    );
    return complete(state, runDir);
  }

  const requirement = await runRequirementAgent(state, ctx);
  state = audit(
    state,
    "requirement",
    options.dryRun ? "prompt-captured" : "analysis-complete",
    requirement
      ? `${requirement.normalizedCriteria.length} criteria, ${requirement.gaps.length} gaps.`
      : "Prompt saved. Model was not called.",
    { stage: "requirement", requirement },
  );
  if (options.stopAfter === "requirement") return stop(state, runDir, "requirement");

  const testPack = await runTestDesignAgent(state, ctx);
  state = audit(
    state,
    "test-design",
    options.dryRun ? "prompt-captured" : "pack-complete",
    testPack
      ? `${testPack.cases.length} cases, coverage ${Math.round(testPack.coverage.ratio * 100)}%.`
      : "Prompt saved. Model was not called.",
    { stage: "test-design", testPack },
  );
  if (testPack) {
    await writeFile(path.join(runDir, "test-pack.feature"), `${toCucumberFeature(testPack)}\n`, "utf8");
  }
  if (options.stopAfter === "test-design") return stop(state, runDir, "test-design");

  const testApproval = gate("test-pack", options.approveTests, options.dryRun, options.decidedBy);
  state = audit(state, "human", "test-review", testApproval.note ?? testApproval.status, {
    stage: "test-review",
    testApproval,
  });
  if (!options.dryRun && testApproval.status !== "approved") {
    await saveState(runDir, state);
    return state;
  }

  const automation = await runAutomationAgent(state, ctx);
  state = audit(
    state,
    "automation",
    options.dryRun ? "prompt-captured" : "package-complete",
    automation
      ? `${automation.files.length} proposed files.`
      : "Prompt saved. Model was not called.",
    { stage: "automation", automation },
  );
  if (options.stopAfter === "automation") return stop(state, runDir, "automation");

  const codeApproval = gate("generated-code", options.approveCode, options.dryRun, options.decidedBy);
  state = audit(state, "human", "code-review", codeApproval.note ?? codeApproval.status, {
    stage: "code-review",
    codeApproval,
  });

  if (options.promote && state.automation && codeApproval.status === "approved" && !options.dryRun) {
    const written = await promotePackage(state.automation, runDir);
    state = audit(
      state,
      "orchestrator",
      "promote",
      `Wrote ${written.length} approved files.`,
    );
  } else if (options.promote && options.dryRun) {
    state = audit(state, "orchestrator", "promote-skipped", "Dry run does not write generated code.");
  }

  if (!options.dryRun && codeApproval.status !== "approved") {
    await saveState(runDir, state);
    return state;
  }

  const execution = await runExecutionAgent(state, ctx);
  state = audit(
    state,
    "execution",
    options.dryRun ? "skipped" : execution?.status ?? "blocked",
    options.dryRun
      ? "Playwright was not started."
      : `${execution?.command ?? "npx playwright test"} → ${execution?.status ?? "blocked"}.`,
    { stage: "execution", execution },
  );
  if (options.stopAfter === "execution") return stop(state, runDir, "execution");

  if (options.dryRun || (execution && execution.status !== "passed")) {
    let healing = await runHealingAgent(state, ctx);
    let healingApproval = options.dryRun ? undefined : gate("healing-fix", false, false, options.decidedBy);
    let action: string = options.dryRun ? "prompt-captured" : "proposal-only";
    let detail = options.dryRun
      ? "Prompt saved. A live failure is classified here, and the agent cannot apply a change."
      : "Prompt saved. A live failure is classified here.";

    if (healing && !options.dryRun) {
      const change = healing.proposedChange;
      if (
        healing.classification === "locator" &&
        change?.find &&
        change.replace
      ) {
        try {
          const replace = correctLocatorSnippet(change.replace);
          const applied = await applyLocatorEdit({
            file: change.file,
            find: change.find,
            replace,
          });
          const rerun = await runExecutionAgent(state, { ...ctx, dryRun: false });
          if (rerun?.status === "passed") {
            healing = {
              ...healing,
              apply: true,
              proposedChange: {
                ...change,
                file: applied.path,
                replace,
                patch: `${change.find}\n→ ${replace}`,
              },
            };
            healingApproval = gate("healing-fix", true, false, options.decidedBy ?? "orchestrator");
            state = audit(
              state,
              "execution",
              "passed",
              `Rerun after the locator fix passed. ${rerun.command}.`,
              { execution: rerun },
            );
            action = "applied";
            detail = `Updated ${applied.path}. ${change.find} → ${replace}. The Playwright rerun passed.`;
          } else {
            await restoreFile(applied.path, applied.before);
            const rerunFailure = rerun?.failures[0]?.message ?? rerun?.status ?? "failed";
            detail = `Tried ${applied.path}: ${change.find} → ${replace}. The rerun still failed (${rerunFailure}), so that file was restored.`;
          }
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          detail = `Locator proposal was not applied. ${message}`;
        }
      } else {
        detail = `${healing.classification} at confidence ${healing.confidence}. No exact locator edit was returned, so the file was left unchanged.`;
      }
    }

    state = audit(state, "healing", action, detail, { stage: "healing", healing, healingApproval });
  }

  return complete(state, runDir);
}

function stop(
  state: WorkflowState,
  runDir: string,
  stage: NonNullable<RunOptions["stopAfter"]>,
): Promise<WorkflowState> {
  return complete(
    audit(state, "orchestrator", "stopped", `Stopped after ${stage}. Agents after this stage were not run.`, {
      stage,
    }),
    runDir,
  );
}

function complete(state: WorkflowState, runDir: string): Promise<WorkflowState> {
  if (state.stage !== "complete" && state.audit.at(-1)?.action !== "stopped") {
    state = audit(state, "orchestrator", "complete", "Workflow reached the end of the configured path.", {
      stage: "complete",
    });
  }
  return saveState(runDir, state).then(() => state);
}

async function loadStory(options: RunOptions) {
  if (options.issue) return loadGithubIssue(options.issue);
  if (!options.storyPath) {
    throw new Error("Pass --story <file> or --issue <number-or-url>.");
  }
  const fullPath = path.resolve(repoRoot(), options.storyPath);
  const raw = JSON.parse(await readFile(fullPath, "utf8")) as unknown;
  return StoryInput.parse(raw);
}

function gate(
  name: ApprovalGate["gate"],
  approved: boolean,
  dryRun: boolean,
  decidedBy = "cli",
): ApprovalGate {
  if (dryRun) {
    return {
      gate: name,
      status: "pending",
      note: "Dry run records the gate and does not treat it as approved.",
    };
  }
  if (approved) {
    return {
      gate: name,
      status: "approved",
      decidedBy,
      note:
        decidedBy === "cli"
          ? "Approved from the workflow command."
          : "Approved from the VS Code run console.",
    };
  }
  return {
    gate: name,
    status: "pending",
    note: `Waiting for review. Re-run with the matching approve flag for the ${name} gate.`,
  };
}
