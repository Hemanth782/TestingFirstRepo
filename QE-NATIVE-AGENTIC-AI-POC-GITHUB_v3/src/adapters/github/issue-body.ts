import { DEMO_TARGET } from "../../config.js";

export interface GithubIssue {
  number: number;
  title: string;
  body: string;
  url: string;
}

export function section(body: string, heading: string): string | undefined {
  const pattern = new RegExp(`##\\s*${heading}\\s*\\r?\\n([\\s\\S]*?)(?=\\r?\\n##\\s|$)`, "i");
  const match = body.match(pattern);
  const value = match?.[1]?.trim();
  return value || undefined;
}

export function parseAcceptanceCriteria(body: string): string[] {
  const block = section(body, "Acceptance criteria");
  if (!block) return [];
  return block
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => /^[-*]\s+/.test(line))
    .map((line) => line.replace(/^[-*]\s+/, "").trim())
    .filter(Boolean);
}

export function parseLabeledLine(block: string | undefined, label: string): string | undefined {
  if (!block) return undefined;
  const pattern = new RegExp(`^[-*]\\s*${label}\\s*:\\s*(.+)$`, "im");
  return block.match(pattern)?.[1]?.trim();
}

export function cleanUrl(value: string): string {
  return value.trim().replace(/^<|>$/g, "").replace(/`/g, "");
}

export function parseIssue(issue: GithubIssue) {
  const criteria = parseAcceptanceCriteria(issue.body);
  if (criteria.length === 0) {
    throw new Error(
      "Issue is missing an Acceptance criteria section with at least one bullet.",
    );
  }

  const application = section(issue.body, "Application");
  const description = section(issue.body, "Description") ?? issue.body.trim();
  const baseUrl = cleanUrl(parseLabeledLine(application, "URL") ?? DEMO_TARGET.baseUrl);

  return {
    id: `GH-${issue.number}`,
    source: "github-issue" as const,
    url: issue.url,
    title: issue.title.trim(),
    description,
    acceptanceCriteria: criteria,
    application: {
      name: parseLabeledLine(application, "Name") ?? DEMO_TARGET.name,
      baseUrl,
      scenario: parseLabeledLine(application, "Scenario") ?? DEMO_TARGET.scenario,
    },
  };
}
