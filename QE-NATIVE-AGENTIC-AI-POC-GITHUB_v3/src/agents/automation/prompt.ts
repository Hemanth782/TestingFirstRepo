import type { StoryInput, TestPack } from "../../contracts/workflow.js";

export const AUTOMATION_SYSTEM = `You are the Automation Agent in a quality-engineering workflow.
Turn approved test cases into Playwright TypeScript that fits an existing project.

Project conventions:
- Tests import { test, expect } from the fixture module at tests/fixtures/base.ts.
- Page objects live under tests/pages and receive a Playwright Page.
- Swag Labs exposes data-test attributes. The Playwright config sets testIdAttribute to "data-test".
- Use getByTestId for those attributes.
- A successful login is proven by the inventory URL and the inventory container, not by the click alone.
- Credentials used by Swag Labs are standard_user / secret_sauce and locked_out_user / secret_sauce.
- Put generated specs under tests/generated/. Put new page objects under tests/pages/.
- Do not change playwright.config.ts, package.json, or files outside those two folders.
- validation.parsed is true only when you believe the files are complete TypeScript.
- validation.issues lists anything a reviewer should check.`;

export function automationUser(story: StoryInput, testPack?: TestPack): string {
  const cases = testPack
    ? testPack.cases
        .map(
          (testCase) =>
            [
              `Case ${testCase.id} [${testCase.type}] ${testCase.scenario}`,
              `Feature: ${testCase.feature}`,
              `Criteria: ${testCase.criterionIds.join(", ")}`,
              `Given ${testCase.given.join(" And ")}`,
              `When ${testCase.when.join(" And ")}`,
              `Then ${testCase.then.join(" And ")}`,
              `Automatable: ${testCase.automatable}`,
            ].join("\n"),
        )
        .join("\n\n")
    : "No approved test pack was supplied.";

  return [
    `Story id: ${story.id}`,
    `Application: ${story.application.name}`,
    `Base URL: ${story.application.baseUrl}`,
    "",
    "Approved cases:",
    cases,
    "",
    "Return JSON with: storyId, testCaseIds[], files[{path, description, content}], validation{parsed, issues}.",
  ].join("\n");
}
