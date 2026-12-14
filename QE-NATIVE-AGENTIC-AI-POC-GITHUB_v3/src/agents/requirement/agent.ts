import { RequirementAnalysis, type WorkflowState } from "../../contracts/workflow.js";
import { runStructured, type AgentContext } from "../structured.js";
import { REQUIREMENT_SYSTEM, requirementUser } from "./prompt.js";

export async function runRequirementAgent(state: WorkflowState, ctx: AgentContext) {
  return runStructured({
    name: "requirement",
    schema: RequirementAnalysis,
    system: REQUIREMENT_SYSTEM,
    user: requirementUser(state.story),
    ctx,
  });
}
