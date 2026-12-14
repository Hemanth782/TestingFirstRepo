import type { RunOptions } from "../orchestrator/workflow.js";
import { runWorkflow } from "../orchestrator/workflow.js";

/**
 * One entry for the five QE agents.
 * Run end to end from the VS Code panel (End to end) or the command QE: Run end to end.
 * Each agent still lives in its own folder, and as a Copilot agent under .github/agents,
 * so it can be chosen on its own.
 */
export const QE_AGENTS = [
  {
    id: "requirement",
    stage: "requirement",
    title: "Requirement",
    task: "Normalize the story and flag gaps.",
  },
  {
    id: "test-design",
    stage: "test-design",
    title: "Test design",
    task: "Write positive, negative, and boundary cases.",
  },
  {
    id: "automation",
    stage: "automation",
    title: "Automation",
    task: "Generate Playwright TypeScript.",
  },
  {
    id: "execution",
    stage: "execution",
    title: "Execution",
    task: "Run the Playwright suite.",
  },
  {
    id: "healing",
    stage: "healing",
    title: "Healing",
    task: "Fix a broken locator, update the file, and rerun Playwright.",
  },
] as const;

export type QeAgentId = (typeof QE_AGENTS)[number]["id"];

const ORDER: QeAgentId[] = QE_AGENTS.map((agent) => agent.id);

export function knownAgent(value: string): value is QeAgentId {
  return ORDER.includes(value as QeAgentId);
}

export async function runEndToEnd(options: RunOptions) {
  return runCollated({ ...options, agents: ORDER });
}

export async function runCollated(options: RunOptions & { agents?: readonly string[] }) {
  const agents = normalize(options.agents);
  if (agents.length === 1 && agents[0] === "execution") {
    return runWorkflow({
      ...options,
      dryRun: false,
      playwrightOnly: true,
      approveTests: false,
      approveCode: true,
      stopAfter: undefined,
    });
  }

  const last = agents[agents.length - 1];
  const full = agents.length === ORDER.length;
  const throughExecution = last === "execution" || last === "healing";
  return runWorkflow({
    ...options,
    dryRun: options.dryRun,
    playwrightOnly: false,
    approveTests: options.dryRun ? options.approveTests : options.approveTests || last !== "requirement" && last !== "test-design",
    approveCode: options.dryRun ? options.approveCode : options.approveCode || throughExecution,
    stopAfter: full || options.dryRun ? undefined : last,
  });
}

function normalize(agents: readonly string[] | undefined): QeAgentId[] {
  const requested = new Set((agents ?? ORDER).filter(knownAgent));
  const ordered = ORDER.filter((id) => requested.has(id));
  if (ordered.length === 0) {
    throw new Error("Drag an agent onto its stage, or run end to end.");
  }
  return ordered;
}
