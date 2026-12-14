import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { correctLocatorSnippet, replaceOnce } from "./heal-apply.js";
import { toCucumberFeature } from "../contracts/workflow.js";
import { assertSafePath } from "./promote.js";
import { loadState } from "./run-store.js";
import { runWorkflow } from "./workflow.js";

test("a test pack is written as a Cucumber feature", () => {
  const feature = toCucumberFeature({
    storyId: "SWAG-LOGIN-001",
    coverage: {
      criteriaTotal: 1,
      criteriaCovered: 1,
      ratio: 1,
      target: 0.8,
      meetsTarget: true,
    },
    cases: [
      {
        id: "TC-1",
        feature: "Sign in to Swag Labs",
        scenario: "Standard shopper sees the product list",
        type: "positive",
        criterionIds: ["AC-1"],
        given: ["the shopper is on the login page"],
        when: ["the shopper signs in as standard_user"],
        then: ["the inventory page opens", "the product list is visible"],
        automatable: true,
      },
    ],
  });
  assert.match(feature, /^Feature: Sign in to Swag Labs/);
  assert.match(feature, /Scenario: Standard shopper sees the product list/);
  assert.match(feature, /Given the shopper is on the login page/);
  assert.match(feature, /When the shopper signs in as standard_user/);
  assert.match(feature, /Then the inventory page opens/);
  assert.match(feature, /And the product list is visible/);
});

test("a mistyped Swag Labs test id is corrected to the published data-test value", () => {
  assert.equal(
    correctLocatorSnippet('getByTestId("usename")'),
    'getByTestId("username")',
  );
  assert.equal(
    correctLocatorSnippet("getByTestId('user-name')"),
    "getByTestId('username')",
  );
  assert.equal(
    correctLocatorSnippet('getByTestId("password")'),
    'getByTestId("password")',
  );
});

test("a locator fix replaces one exact snippet", () => {
  const source = 'await page.getByTestId("usename").fill(username);\n';
  assert.equal(
    replaceOnce(source, 'getByTestId("usename")', 'getByTestId("user-name")'),
    'await page.getByTestId("user-name").fill(username);\n',
  );
  assert.throws(() => replaceOnce(source, "missing", "other"));
  assert.throws(() => replaceOnce(`${source}${source}`, 'getByTestId("usename")', 'getByTestId("user-name")'));
});

test("promotion only allows generated tests and page objects", () => {
  assert.equal(
    assertSafePath("tests/generated/login.spec.ts"),
    "tests/generated/login.spec.ts",
  );
  assert.equal(assertSafePath("tests/pages/login.page.ts"), "tests/pages/login.page.ts");
  assert.throws(() => assertSafePath("../package.json"));
  assert.throws(() => assertSafePath("src/index.ts"));
  assert.throws(() => assertSafePath("tests/generated/../../package.json"));
});

test("a live run without Copilot is refused", async () => {
  await assert.rejects(
    () =>
      runWorkflow({
        storyPath: "demo/stories/swag-labs-login.json",
        dryRun: false,
        approveTests: false,
        approveCode: false,
        promote: false,
      }),
    /GitHub Copilot/,
  );
});

test("a run can stop after the agent that was placed", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "qe-run-"));
  const state = await runWorkflow({
    storyPath: "demo/stories/swag-labs-login.json",
    dryRun: true,
    approveTests: false,
    approveCode: false,
    promote: false,
    runsRoot: root,
    stopAfter: "requirement",
  });

  assert.equal(state.stage, "requirement");
  const actors = state.audit.map((event) => event.actor);
  assert.ok(actors.includes("requirement"));
  assert.equal(actors.includes("test-design"), false);
  assert.equal(actors.includes("execution"), false);
});

test("dry run walks every agent and writes a pending review state", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "qe-run-"));
  const state = await runWorkflow({
    storyPath: "demo/stories/swag-labs-login.json",
    dryRun: true,
    approveTests: false,
    approveCode: false,
    promote: false,
    runsRoot: root,
  });

  assert.equal(state.dryRun, true);
  assert.equal(state.stage, "complete");
  assert.equal(state.story.id, "SWAG-LOGIN-001");
  assert.equal(state.requirement, undefined);
  assert.equal(state.testApproval?.status, "pending");
  assert.equal(state.codeApproval?.status, "pending");
  assert.equal(state.execution, undefined);
  assert.equal(state.healing, undefined);

  const actors = state.audit.map((event) => event.actor);
  for (const actor of ["requirement", "test-design", "automation", "execution", "healing"]) {
    assert.ok(actors.includes(actor), `missing audit actor ${actor}`);
  }

  const saved = await loadState(state.runId, root);
  assert.equal(saved.stage, "complete");
  assert.equal(saved.story.application.baseUrl, "https://www.saucedemo.com");
});
