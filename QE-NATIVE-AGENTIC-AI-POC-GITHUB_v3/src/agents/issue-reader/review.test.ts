import assert from "node:assert/strict";
import test from "node:test";
import { extractCriteria, renderComment, reviewIssue } from "./review.js";

const GOOD = `## Description
As a shopper, I want to sign in so that I can buy.

## Acceptance criteria
- When I submit a valid username and password, then the inventory page is displayed.
- When I submit an empty password, then an error is shown and the inventory does not open.

Test Data:
Username: standard_user
Password: from the CI secret

## Application
- Name: Swag Labs
- URL: https://www.saucedemo.com/
- Scenario: login
`;

test("a complete issue has no findings", () => {
  assert.deepEqual(reviewIssue(GOOD).findings, []);
});

test("parses AC-prefixed lines and keeps the section's items only", () => {
  const items = extractCriteria("## Acceptance criteria\nAC1 | When a, then b shows.\nAC2 | When c, then d shows.\n\n## Application\n- Name: X");
  assert.deepEqual(items.map((i) => i.id), ["AC1", "AC2"]);
});

test("without a heading only AC lines are criteria", () => {
  const items = extractCriteria("- Name: Amazon\nAC1 | When a, then b shows.");
  assert.equal(items.length, 1);
});

test("flags missing criteria as high", () => {
  const { findings } = reviewIssue("Just do the thing");
  assert.ok(findings.some((f) => f.severity === "high" && f.where === "Acceptance criteria"));
});

test("flags a criterion with no result, a placeholder, and missing password", () => {
  const body = `## Description
As a user, I want x so that y.

## Acceptance criteria
AC1 | When a shopper signs in and picks a phone.
AC2 | Given a signed-in shopper, then the header shows "Hello, <name>".

Test Data:
Username: someone

## Application
- Name: A
- URL: https://a.example/
- Scenario: s
`;
  const { findings } = reviewIssue(body);
  assert.ok(findings.some((f) => f.where === "AC1" && f.severity === "high"));
  assert.ok(findings.some((f) => f.where === "AC2" && /placeholder/.test(f.message)));
  assert.ok(findings.some((f) => f.where === "Test data" && /password/.test(f.message)));
});

test("comment carries the marker and never quotes the issue body", () => {
  const comment = renderComment(reviewIssue("Password: hunter2\nAC1 | When a, then b shows."));
  assert.ok(comment.startsWith("<!-- qe-issue-reader -->"));
  assert.ok(!comment.includes("hunter2"));
});
