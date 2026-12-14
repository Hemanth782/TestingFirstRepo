import { AutomationPackage, type WorkflowState } from "../../contracts/workflow.js";
import { runStructured, type AgentContext } from "../structured.js";
import { AUTOMATION_SYSTEM, automationUser } from "./prompt.js";

export async function runAutomationAgent(state: WorkflowState, ctx: AgentContext) {
  return runStructured({
    name: "automation",
    schema: AutomationPackage,
    system: AUTOMATION_SYSTEM,
    user: automationUser(state.story, state.testPack),
    ctx,
  });
}
