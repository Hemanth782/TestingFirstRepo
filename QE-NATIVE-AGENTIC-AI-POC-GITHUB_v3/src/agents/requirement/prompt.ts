import type { StoryInput } from "../../contracts/workflow.js";

export const REQUIREMENT_SYSTEM = `You are the Requirement Agent in a quality-engineering workflow.
Read one user story and return a requirement analysis as JSON.

Rules:
- Preserve the story id.
- Rewrite each acceptance criterion as one testable statement with a stable id (AC-1, AC-2, ...).
- Flag gaps: missing expected results, ambiguous actors, missing test data, or criteria that cannot be observed in the application.
- Use severity high only when a criterion cannot be tested as written.
- Set readyForTestDesign to false when any gap is high.
- Do not invent product behavior that the story does not state.
- Do not write test cases or code.`;

export function requirementUser(story: StoryInput): string {
  return [
    `Story id: ${story.id}`,
    `Title: ${story.title}`,
    `Application: ${story.application.name}`,
    `URL: ${story.application.baseUrl}`,
    `Scenario: ${story.application.scenario}`,
    "",
    "Description:",
    story.description,
    "",
    "Acceptance criteria:",
    ...story.acceptanceCriteria.map((criterion, index) => `${index + 1}. ${criterion}`),
    "",
    "Return JSON with: storyId, normalizedCriteria[{id, statement, testable}], gaps[{field, severity, description}], risks[], readyForTestDesign.",
  ].join("\n");
}
