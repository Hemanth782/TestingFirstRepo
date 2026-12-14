import { cleanUrl, parseLabeledLine, section } from "../../adapters/github/issue-body.js";

export type Severity = "high" | "medium" | "low";

export interface Criterion {
  id: string;
  text: string;
}

export interface Finding {
  severity: Severity;
  where: string;
  message: string;
  suggestion: string;
}

export interface ReviewResult {
  criteria: Criterion[];
  findings: Finding[];
}

export const COMMENT_MARKER = "<!-- qe-issue-reader -->";

const ITEM = /^(?:[-*]\s+|\d+[.)]\s+|(AC[-\s]?\d+)\s*[|:.)-]\s*)(.+)$/i;
const CONDITION = /\b(given|when|if|after|once|on|while)\b/i;
const OUTCOME =
  /\b(then|should|must|will|shows?|displayed?|displays?|opens?|visible|error|appears?|redirects?|increases?|decreases?|navigates?|loads?|message|equals?|contains?)\b/i;
const VAGUE =
  /\b(etc\.?|and so on|properly|correctly|appropriate(?:ly)?|as expected|user[- ]friendly|quickly|fast|works? fine)\b/i;
export const LOGIN = /\b(sign(?:s|ed)?[- ]?in|log(?:s|ged)?[- ]?in|login|password|credentials|registered)\b/i;
const NEGATIVE =
  /\b(error|invalid|fail(?:s|ed|ure)?|not|cannot|can't|locked|empty|incorrect|rejected|denied|blank)\b/i;

export function extractCriteria(body: string): Criterion[] {
  const block = section(body, "Acceptance criteria");
  const items: Criterion[] = [];
  for (const raw of (block ?? body).split(/\r?\n/)) {
    const match = raw.trim().match(ITEM);
    if (!match) continue;
    // Without a heading, only explicit "AC1 | ..." lines count, so other bullets are not misread.
    if (!block && !match[1]) continue;
    items.push({
      id: match[1]?.replace(/[-\s]/g, "").toUpperCase() ?? `AC${items.length + 1}`,
      text: match[2].trim(),
    });
  }
  return items;
}

export function reviewIssue(body: string): ReviewResult {
  const criteria = extractCriteria(body);
  const findings: Finding[] = [];
  const add = (severity: Severity, where: string, message: string, suggestion: string) =>
    findings.push({ severity, where, message, suggestion });

  if (!section(body, "Description") && !/\bas an?\b[\s\S]*\bi want\b/i.test(body)) {
    add(
      "medium",
      "Description",
      "No description of who needs this and why.",
      'Add a "## Description" section: "As a <role>, I want to <action> so that <outcome>."',
    );
  }

  const application = section(body, "Application");
  if (!application) {
    add(
      "medium",
      "Application",
      "No Application section.",
      'Add "## Application" with "- Name:", "- URL:" and "- Scenario:" lines.',
    );
  } else {
    for (const label of ["Name", "URL", "Scenario"]) {
      if (!parseLabeledLine(application, label)) {
        add("medium", "Application", `Application ${label} is missing.`, `Add "- ${label}: ..." under "## Application".`);
      }
    }
    const url = parseLabeledLine(application, "URL");
    if (url && !/^https?:\/\//i.test(cleanUrl(url))) {
      add("medium", "Application", "Application URL is not an http(s) URL.", "Use a full URL such as https://example.com/.");
    }
  }

  if (criteria.length === 0) {
    add(
      "high",
      "Acceptance criteria",
      "No acceptance criteria found.",
      'Add "## Acceptance criteria" with one testable statement per line, e.g. "AC1 | When <condition>, then <observable result>."',
    );
    return { criteria, findings };
  }

  for (const { id, text } of criteria) {
    if (!OUTCOME.test(text)) {
      add("high", id, "No observable expected result.", "State what the shopper sees or what changes, e.g. 'then <element> is displayed'.");
    }
    if (!CONDITION.test(text)) {
      add("medium", id, "No trigger or precondition.", "Start with 'Given <state>, when <action>'.");
    }
    const vague = text.match(VAGUE)?.[0];
    if (vague) {
      add("low", id, `Vague wording "${vague}".`, "Replace it with a concrete, checkable value or behaviour.");
    }
    if (/<[^<>\s][^<>]*>/.test(text)) {
      add("low", id, "Contains an unresolved <placeholder>.", "Say how the value is determined, e.g. the name from the test data.");
    }
  }

  if (criteria.some((c) => LOGIN.test(c.text)) || LOGIN.test(body)) {
    const combined = /\S+@\S+\.\S+\/\S+/.test(body);
    const hasUser = combined || /\b(user\s*name|un|email)\s*[:=]/i.test(body);
    const hasPassword = combined || /\b(password|pwd)\s*[:=]/i.test(body);
    const missing = [!hasUser && "username", !hasPassword && "password"].filter(Boolean);
    if (missing.length > 0) {
      add(
        "medium",
        "Test data",
        `Sign-in is needed but the test data has no ${missing.join(" or ")}.`,
        "Say where the credential is kept (for example a CI secret). Do not paste real passwords into the issue.",
      );
    }
  }

  const username = body.match(/^\s*(?:user\s*name|email)\s*:[ \t]*(.*)$/im)?.[1].trim();
  if (username !== undefined) {
    if (!username || /^(?:<.*>|tbd|x{3,}|n\/a)$/i.test(username)) {
      add("medium", "Test data", "Username is empty or a placeholder.", "Give the test username or email.");
    } else if (username.includes("@") && !/^\S+@\S+\.\S+$/.test(username)) {
      add("medium", "Test data", "Username looks like an email but is not a valid address.", "Check the address for typos.");
    }
  }

  if (!criteria.some((c) => NEGATIVE.test(c.text))) {
    add("low", "Acceptance criteria", "No negative or error-path criterion.", "Add at least one criterion for invalid input or a failure case.");
  }

  return { criteria, findings };
}

const ORDER: Severity[] = ["high", "medium", "low"];

export function renderReview(review: ReviewResult): string {
  if (review.findings.length === 0) {
    return `${review.criteria.length} acceptance criteria found. No gaps detected by the rule-based check.`;
  }
  const lines = [`${review.criteria.length} acceptance criteria found. ${review.findings.length} gap(s):`, ""];
  for (const severity of ORDER) {
    for (const f of review.findings.filter((x) => x.severity === severity)) {
      lines.push(`- **${severity}** · ${f.where}: ${f.message} Fix: ${f.suggestion}`);
    }
  }
  return lines.join("\n");
}

export function renderComment(review: ReviewResult): string {
  return [
    COMMENT_MARKER,
    "### QE Issue Reader: acceptance criteria review",
    "",
    renderReview(review),
    "",
    "_Rule-based check, not a replacement for review. Update the issue and this comment refreshes on the next run._",
  ].join("\n");
}
