import assert from "node:assert/strict";
import test from "node:test";
import { parseAcceptanceCriteria, parseIssue } from "./issue-body.js";

const body = `## Description
A shopper signs in to Swag Labs.

## Acceptance criteria
- Valid credentials open the inventory.
- A locked-out shopper sees an error.

## Application
- Name: Swag Labs
- URL: https://www.saucedemo.com/
- Scenario: login
`;

test("acceptance criteria are the bullets under that heading", () => {
  assert.deepEqual(parseAcceptanceCriteria(body), [
    "Valid credentials open the inventory.",
    "A locked-out shopper sees an error.",
  ]);
});

test("a GitHub issue becomes the story contract", () => {
  const story = parseIssue({
    number: 12,
    title: "Sign in",
    body,
    url: "https://github.com/example/qe/issues/12",
  });
  assert.equal(story.id, "GH-12");
  assert.equal(story.source, "github-issue");
  assert.equal(story.application.name, "Swag Labs");
  assert.equal(story.application.baseUrl, "https://www.saucedemo.com/");
  assert.equal(story.application.scenario, "login");
  assert.equal(story.acceptanceCriteria.length, 2);
});

test("an issue without criteria is rejected", () => {
  assert.throws(() =>
    parseIssue({
      number: 1,
      title: "Empty",
      body: "## Description\nNo criteria yet.",
      url: "https://github.com/example/qe/issues/1",
    }),
  );
});
