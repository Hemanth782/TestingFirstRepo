import type { RequirementAnalysis, StoryInput } from "../../contracts/workflow.js";
import { COVERAGE_TARGET } from "../../contracts/workflow.js";

export const TEST_DESIGN_SYSTEM = `You are the Test Design Agent in a quality-engineering workflow.
Design a reviewable test pack from a story and its normalized acceptance criteria.

Rules:
- Include positive, negative, and boundary cases where the criteria support them.
- Every case links to one or more criterion ids from the analysis. Do not invent criterion ids.
- Write each case in Cucumber Gherkin: one Feature, one Scenario, and Given / When / Then steps.
- Given is the starting state. When is the action. Then is the observable outcome. Extra lines in the same group are And steps.
- Do not put the keywords Given, When, or Then inside the step text.
- Steps must be executable against the named web application.
- Mark automatable true only when the case can be expressed as a browser check.
- Coverage numbers will be recalculated by the orchestrator. Still include a coverage object.
- Do not write Playwright code.`;

export function testDesignUser(story: StoryInput, analysis?: RequirementAnalysis): string {
  const criteria = analysis
    ? analysis.normalizedCriteria
        .map((item) => `- ${item.id}: ${item.statement} (testable: ${item.testable})`)
        .join("\n")
    : story.acceptanceCriteria.map((item, index) => `- AC-${index + 1}: ${item}`).join("\n");

  const gaps = analysis?.gaps.length
    ? analysis.gaps
        .map((gap) => `- [${gap.severity}] ${gap.field}: ${gap.description}`)
        .join("\n")
    : "- none supplied";

  return [
    `Story id: ${story.id}`,
    `Title: ${story.title}`,
    `Application: ${story.application.name} (${story.application.baseUrl})`,
    `Scenario: ${story.application.scenario}`,
    `Coverage target: ${COVERAGE_TARGET}`,
    "",
    "Criteria:",
    criteria,
    "",
    "Known gaps:",
    gaps,
    "",
    "Return JSON with: storyId, cases[{id, feature, scenario, type, criterionIds, given[], when[], then[], automatable}], coverage{criteriaTotal, criteriaCovered, ratio, target, meetsTarget}.",
    "type is one of: positive, negative, boundary.",
    "given, when, and then are Cucumber steps without the keyword. Example given: [\"the shopper is on the login page\"].",
  ].join("\n");
}
