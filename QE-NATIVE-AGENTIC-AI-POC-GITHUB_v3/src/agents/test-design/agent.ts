import { TestPack, verifyCoverage, type WorkflowState } from "../../contracts/workflow.js";
import { runStructured, type AgentContext } from "../structured.js";
import { TEST_DESIGN_SYSTEM, testDesignUser } from "./prompt.js";

export async function runTestDesignAgent(state: WorkflowState, ctx: AgentContext) {
  const pack = await runStructured({
    name: "test-design",
    schema: TestPack,
    system: TEST_DESIGN_SYSTEM,
    user: testDesignUser(state.story, state.requirement),
    ctx,
  });
  if (!pack || !state.requirement) return pack;
  return verifyCoverage(
    pack,
    state.requirement.normalizedCriteria.map((criterion) => criterion.id),
  );
}
