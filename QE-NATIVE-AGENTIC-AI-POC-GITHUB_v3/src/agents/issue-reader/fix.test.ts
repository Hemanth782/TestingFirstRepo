import assert from "node:assert/strict";
import test from "node:test";
import { correctIssueBody, normalizeUrl } from "./fix.js";
import { reviewIssue } from "./review.js";

const BROKEN = `## Description
As a user, I want to open Amazon so that I can add products to cart.

## Acceptance criteria

AC1 | Given a shopper signs in at using the registered email and password, when they search, then results are displayed

Test Data:
Username: someone@example.com

## Application
- Name:  Amazon
- URL:  www.amazon.in
- Scenario: Follow the Acceptance Criteria
`;

test("normalizes urls", () => {
  assert.equal(normalizeUrl(" <www.amazon.in> "), "https://www.amazon.in");
  assert.equal(normalizeUrl("www.amazon.in."), "https://www.amazon.in");
  assert.equal(normalizeUrl("`https://a.example/`"), "https://a.example/");
  assert.equal(normalizeUrl("not a url"), undefined);
});

test("corrects url, sign-in url, full stop and missing password", () => {
  const { body, changes } = correctIssueBody(BROKEN);
  assert.ok(body.includes("- URL: https://www.amazon.in\n"));
  assert.ok(body.includes("- Name: Amazon\n"));
  assert.ok(body.includes("signs in at https://www.amazon.in using"));
  assert.ok(/results are displayed\.\n/.test(body));
  assert.ok(body.includes("Username: someone@example.com\nPassword: from the CI secret\n"));
  assert.equal(changes.length, 5);
});

test("correction is idempotent and keeps CRLF", () => {
  const first = correctIssueBody(BROKEN.replace(/\n/g, "\r\n"));
  assert.ok(first.body.includes("\r\n") && !/[^\r]\n/.test(first.body));
  assert.deepEqual(correctIssueBody(first.body).changes, []);
});

test("does not invent a username or touch a clean issue", () => {
  const clean = "## Acceptance criteria\n- When I sign in, then the inventory is displayed.\n\n## Application\n- Name: A\n- URL: https://a.example/\n- Scenario: s\n";
  assert.deepEqual(correctIssueBody(clean).changes, []);
  assert.ok(!correctIssueBody("AC1 | When I sign in, then it shows.\nPassword:").body.includes("from the CI secret"));
});

test("review flags an empty or malformed username", () => {
  const base = "## Acceptance criteria\nAC1 | When I sign in, then the page is displayed.\nPassword: from the CI secret\n";
  assert.ok(reviewIssue(`${base}Username:\n`).findings.some((f) => /Username is empty/.test(f.message)));
  assert.ok(reviewIssue(`${base}Username: bob@gmail\n`).findings.some((f) => /not a valid/.test(f.message)));
  assert.ok(!reviewIssue(`${base}Username: bob@gmail.com\n`).findings.some((f) => /Username/.test(f.message)));
});

test("structures loose Name/URL/AC lines and fills the supplied URL", () => {
  const loose = 'Name: Amazon India\nURL: \n \nAC 1.When a shopper signs in, then the page shows "Hello, <name>".\n';
  const { body, changes } = correctIssueBody(loose, { url: "https://www.amazon.in/" });
  assert.ok(body.includes("## Acceptance criteria\n\n- When a shopper signs in, then the page shows \"Hello, <name>\"."));
  assert.ok(body.includes("## Application\n- Name: Amazon India\n- URL: https://www.amazon.in/"));
  assert.ok(changes.length >= 3);
  assert.deepEqual(correctIssueBody(body, { url: "https://www.amazon.in/" }).changes, []);
  assert.ok(!reviewIssue(body).findings.some((f) => f.where === "Application" && /URL/.test(f.message)));
});

test("an empty URL under an Application heading takes the supplied URL", () => {
  const body = "## Acceptance criteria\n- When I sign in, then it is displayed.\n\n## Application\n- Name: A\n- URL:\n";
  assert.ok(correctIssueBody(body, { url: "https://a.example/" }).body.includes("- URL: https://a.example/"));
});
