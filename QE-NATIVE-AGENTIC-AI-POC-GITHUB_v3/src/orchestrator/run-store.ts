import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { repoRoot } from "../config.js";
import { WorkflowState, type AuditEvent } from "../contracts/workflow.js";

export function runsRoot(): string {
  return path.join(repoRoot(), "artifacts", "runs");
}

export function makeRunId(now = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  const stamp = [
    now.getFullYear(),
    pad(now.getMonth() + 1),
    pad(now.getDate()),
    "-",
    pad(now.getHours()),
    pad(now.getMinutes()),
    pad(now.getSeconds()),
  ].join("");
  const suffix = Math.random().toString(36).slice(2, 6);
  return `run-${stamp}-${suffix}`;
}

export async function createRunDir(runId: string, root = runsRoot()): Promise<string> {
  const dir = path.join(root, runId);
  await mkdir(dir, { recursive: true });
  return dir;
}

export async function saveState(runDir: string, state: WorkflowState): Promise<void> {
  const parsed = WorkflowState.parse(state);
  await writeFile(path.join(runDir, "state.json"), `${JSON.stringify(parsed, null, 2)}\n`, "utf8");
}

export async function loadState(runId: string, root = runsRoot()): Promise<WorkflowState> {
  const file = path.join(root, runId, "state.json");
  const raw = JSON.parse(await readFile(file, "utf8")) as unknown;
  return WorkflowState.parse(raw);
}

export function audit(
  state: WorkflowState,
  actor: string,
  action: string,
  detail: string,
  patch: Partial<WorkflowState> = {},
): WorkflowState {
  const at = new Date().toISOString();
  const event: AuditEvent = { at, actor, action, detail };
  return WorkflowState.parse({
    ...state,
    ...patch,
    updatedAt: at,
    audit: [...state.audit, event],
  });
}
