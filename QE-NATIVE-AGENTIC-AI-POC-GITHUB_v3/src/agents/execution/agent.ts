import { spawn } from "node:child_process";
import { copyFile, mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import { repoRoot } from "../../config.js";
import { ExecutionResult, type WorkflowState } from "../../contracts/workflow.js";
import type { AgentContext } from "../structured.js";

const COMMAND = "npx playwright test";

interface PwError {
  message?: string;
}

interface PwResult {
  status?: string;
  error?: PwError;
}

interface PwTest {
  results?: PwResult[];
}

interface PwSpec {
  title?: string;
  ok?: boolean;
  tests?: PwTest[];
}

interface PwSuite {
  title?: string;
  specs?: PwSpec[];
  suites?: PwSuite[];
}

interface PwReport {
  suites?: PwSuite[];
}

export async function runExecutionAgent(
  state: WorkflowState,
  ctx: AgentContext,
): Promise<ExecutionResult | undefined> {
  if (ctx.dryRun) return undefined;

  const startedAt = new Date().toISOString();
  const { code, stdout, stderr } = await runPlaywright(ctx.headed === true);
  const finishedAt = new Date().toISOString();
  const sourceResults = path.join(repoRoot(), "test-results", "results.json");
  const copiedResults = path.join(ctx.runDir, "playwright-results.json");

  let report: PwReport | undefined;
  try {
    await mkdir(ctx.runDir, { recursive: true });
    await copyFile(sourceResults, copiedResults);
    report = JSON.parse(await readFile(copiedResults, "utf8")) as PwReport;
  } catch {
    report = undefined;
  }

  const failures = report ? collectFailures(report.suites ?? []) : [];
  const stats = report ? countSpecs(report.suites ?? []) : emptyStats();
  const combined = `${stdout}\n${stderr}`;
  const browserMissing = /Executable doesn't exist|browserType\.launch|npx playwright install/i.test(
    combined,
  );

  let status: ExecutionResult["status"];
  if (browserMissing) status = "blocked";
  else if (code === 0 && failures.length === 0) status = "passed";
  else status = "failed";

  if (!report && status === "failed") {
    failures.push({
      title: "Playwright run",
      message: (stderr || stdout || `Playwright exited with code ${code}`).slice(0, 4000),
    });
  }

  return ExecutionResult.parse({
    storyId: state.story.id,
    command: ctx.headed ? `${COMMAND} --headed` : COMMAND,
    status,
    startedAt,
    finishedAt,
    stats,
    reportPath: "playwright-report/index.html",
    resultsPath: report
      ? path.relative(repoRoot(), copiedResults).replace(/\\/g, "/")
      : undefined,
    failures,
  });
}

function emptyStats() {
  return { total: 0, passed: 0, failed: 0, skipped: 0 };
}

function countSpecs(suites: PwSuite[]) {
  const stats = emptyStats();
  walk(suites, (spec) => {
    stats.total += 1;
    if (spec.ok) stats.passed += 1;
    else stats.failed += 1;
  });
  return stats;
}

function collectFailures(suites: PwSuite[]) {
  const failures: { title: string; message: string }[] = [];
  walk(suites, (spec) => {
    if (spec.ok) return;
    const message =
      spec.tests
        ?.flatMap((testCase) => testCase.results ?? [])
        .map((result) => result.error?.message)
        .find((value) => value && value.trim()) ?? "Spec failed without an error message.";
    failures.push({ title: spec.title ?? "Untitled spec", message });
  });
  return failures;
}

function walk(suites: PwSuite[], visit: (spec: PwSpec) => void): void {
  for (const suite of suites) {
    for (const spec of suite.specs ?? []) visit(spec);
    if (suite.suites) walk(suite.suites, visit);
  }
}

function runPlaywright(headed: boolean): Promise<{ code: number; stdout: string; stderr: string }> {
  const args = ["playwright", "test"];
  if (headed) args.push("--headed", "--workers=1");
  return new Promise((resolve, reject) => {
    const child = spawn("npx", args, {
      cwd: repoRoot(),
      shell: process.platform === "win32",
      windowsHide: true,
      env: headed ? { ...process.env, QE_HEADED: "1" } : process.env,
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk: Buffer) => {
      stdout += chunk.toString();
    });
    child.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString();
    });
    child.on("error", reject);
    child.on("close", (code) => resolve({ code: code ?? 1, stdout, stderr }));
  });
}
