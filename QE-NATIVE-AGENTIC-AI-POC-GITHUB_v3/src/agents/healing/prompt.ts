import type { ExecutionResult, StoryInput } from "../../contracts/workflow.js";

export const HEALING_SYSTEM = `You are the Healing and Analysis Agent in a quality-engineering workflow.
Classify one Playwright failure. For locator drift, return an exact edit. The orchestrator writes that edit and reruns Playwright. You do not edit files yourself.

Rules:
- classification is one of: locator, test-code, application-defect, environment, ambiguous.
- Propose a change only when the failure is locator drift and the replacement still checks the same business outcome.
- A click that succeeds is not a passing business check. The expected postcondition must remain in the test.
- For an application defect, test-code issue, environment issue, or ambiguous target: do not propose a change.
- requiresHumanApproval is always true.
- apply is false in your JSON. The orchestrator sets it to true only after the rerun passes.
- find must be copied exactly from the source, including quotes, and must occur once.
- replace is that same snippet with only the locator corrected.
- file must be the source path that contains find. Prefer tests/pages or tests/generated.
- Swag Labs login data-test values are username, password, login-button, and error. getByTestId uses data-test, so the username field is username. The HTML id user-name is not the test id. usename is a typo of username.
- confidence is a number from 0 to 1.
- If the evidence is insufficient, use ambiguous and explain what is missing.`;

export function healingUser(story: StoryInput, execution: ExecutionResult, sources = ""): string {
  const failures = execution.failures.length
    ? execution.failures
        .map((failure) => `Title: ${failure.title}\nMessage: ${failure.message}`)
        .join("\n\n")
    : "No structured failure message was captured.";

  return [
    `Story id: ${story.id}`,
    `Application: ${story.application.name} (${story.application.baseUrl})`,
    `Command: ${execution.command}`,
    `Status: ${execution.status}`,
    `Passed: ${execution.stats.passed}, failed: ${execution.stats.failed}, skipped: ${execution.stats.skipped}`,
    "",
    "Failures:",
    failures,
    "",
    sources ? `Current test sources:\n${sources}` : "Current test sources: none were read.",
    "",
    "Return JSON with: storyId, failureTitle, classification, confidence, rationale, proposedChange{file, summary, find, replace}?, requiresHumanApproval, apply.",
    "apply must be false. find and replace are required when classification is locator.",
  ].join("\n");
}
