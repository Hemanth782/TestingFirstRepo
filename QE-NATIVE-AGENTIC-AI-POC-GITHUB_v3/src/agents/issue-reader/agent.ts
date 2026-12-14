import { execFile } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { repoRoot } from "../../config.js";
import { correctIssueBody, normalizeUrl } from "./fix.js";
import { COMMENT_MARKER, renderComment, renderReview, reviewIssue, type ReviewResult } from "./review.js";

const execFileAsync = promisify(execFile);

export interface IssueReaderOptions {
  /** Issue number or issue URL. */
  issue: string;
  /** owner/name. Defaults to the URL's repo, then the origin remote. */
  repo?: string;
  /** Output folder. Defaults to <repo>/docs/issues. */
  outDir?: string;
  /** Write the review back to the issue as a comment. Needs GITHUB_TOKEN with issue write access. */
  post?: boolean;
  /** Edit the issue body with the safe corrections. Needs GITHUB_TOKEN with issue write access. */
  fix?: boolean;
  /** Application URL to use when the issue's URL is empty. */
  url?: string;
}

export interface IssueReaderResult {
  file: string;
  review: ReviewResult;
  /** Corrections found in the body. Applied only when `bodyUpdated` is true. */
  fixes: string[];
  bodyUpdated: boolean;
  /** What happened to the issue comment. */
  writeBack: "created" | "updated" | "not-needed" | "not-requested";
}

interface RawIssue {
  number: number;
  title: string;
  body: string | null;
  html_url: string;
  state: string;
  user?: { login?: string } | null;
  labels?: ({ name?: string } | string)[];
  assignees?: { login: string }[];
  created_at: string;
  updated_at: string;
  comments: number;
  comments_url: string;
  pull_request?: unknown;
}

interface RawComment {
  id: number;
  user?: { login?: string } | null;
  created_at: string;
  body: string | null;
}

export async function runIssueReaderAgent(options: IssueReaderOptions): Promise<IssueReaderResult> {
  const { repo, number } = await resolveTarget(options);
  const issue = await github<RawIssue>(`/repos/${repo}/issues/${number}`);
  if (issue.pull_request) {
    throw new Error(`#${number} in ${repo} is a pull request, not an issue.`);
  }
  const comments =
    issue.comments > 0 ? await github<RawComment[]>(`${issue.comments_url}?per_page=100`) : [];

  const url = options.url === undefined ? undefined : normalizeUrl(options.url);
  if (options.url !== undefined && !url) {
    throw new Error(`--url "${options.url}" is not an http(s) URL.`);
  }
  const correction = correctIssueBody(issue.body ?? "", { url });
  let bodyUpdated = false;
  if (options.fix && correction.changes.length > 0) {
    requireToken("Editing the issue");
    await github(`/repos/${repo}/issues/${issue.number}`, { method: "PATCH", body: correction.body });
    issue.body = correction.body;
    bodyUpdated = true;
  }

  const review = reviewIssue(issue.body ?? "");

  const outDir = options.outDir ?? path.join(repoRoot(), "docs", "issues");
  await mkdir(outDir, { recursive: true });
  const file = path.join(outDir, `GH-${issue.number}.md`);
  await writeFile(file, renderIssue(issue, comments, review), "utf8");

  let writeBack: IssueReaderResult["writeBack"] = "not-requested";
  if (options.post) {
    writeBack = await postReview(repo, issue.number, review, comments);
  }
  return { file, review, fixes: correction.changes, bodyUpdated, writeBack };
}

function requireToken(action: string): void {
  if (!process.env.GITHUB_TOKEN && !process.env.GH_TOKEN) {
    throw new Error(`${action} needs GITHUB_TOKEN (a token with issue write access).`);
  }
}

async function postReview(
  repo: string,
  number: number,
  review: ReviewResult,
  comments: RawComment[],
): Promise<IssueReaderResult["writeBack"]> {
  requireToken("Writing to the issue");
  const existing = comments.find((c) => c.body?.includes(COMMENT_MARKER));
  if (review.findings.length === 0) return "not-needed";

  const body = renderComment(review);
  if (existing) {
    await github(`/repos/${repo}/issues/comments/${existing.id}`, { method: "PATCH", body });
    return "updated";
  }
  await github(`/repos/${repo}/issues/${number}/comments`, { method: "POST", body });
  return "created";
}

async function resolveTarget({ issue, repo }: IssueReaderOptions) {
  const url = issue.match(/github\.com\/([^/]+\/[^/]+)\/issues\/(\d+)/i);
  if (url) return { repo: url[1], number: url[2] };

  const number = issue.replace(/^#/, "");
  if (!/^\d+$/.test(number)) {
    throw new Error(`"${issue}" is not an issue number or a GitHub issue URL.`);
  }
  return { repo: repo ?? (await originRepo()), number };
}

async function originRepo(): Promise<string> {
  try {
    const { stdout } = await execFileAsync("git", ["remote", "get-url", "origin"], {
      cwd: repoRoot(),
      windowsHide: true,
    });
    const match = stdout.trim().match(/github\.com[:/]([^/]+\/[^/]+?)(?:\.git)?$/i);
    if (match) return match[1];
  } catch {
    // fall through to the error below
  }
  throw new Error("Could not infer the GitHub repo from the origin remote. Pass --repo owner/name.");
}

async function github<T>(
  pathOrUrl: string,
  write?: { method: "POST" | "PATCH"; body: string },
): Promise<T> {
  const url = pathOrUrl.startsWith("http") ? pathOrUrl : `https://api.github.com${pathOrUrl}`;
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "User-Agent": "qe-native-issue-reader",
    "X-GitHub-Api-Version": "2022-11-28",
  };
  // Needed only for private repos or to avoid the anonymous rate limit.
  const token = process.env.GITHUB_TOKEN ?? process.env.GH_TOKEN;
  if (token) headers.Authorization = `Bearer ${token}`;

  if (write) headers["Content-Type"] = "application/json";

  const response = await fetch(url, {
    headers,
    method: write?.method,
    body: write ? JSON.stringify({ body: write.body }) : undefined,
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) {
    const hint =
      response.status === 404
        ? " Check the number and repo. Private repos need GITHUB_TOKEN."
        : response.status === 403 || response.status === 429
          ? " Rate limited, or the token lacks issue write access."
          : "";
    throw new Error(`GitHub API ${response.status} for ${url}.${hint}`);
  }
  return (await response.json()) as T;
}

function renderIssue(issue: RawIssue, comments: RawComment[], review: ReviewResult): string {
  const labels =
    (issue.labels ?? [])
      .map((l) => (typeof l === "string" ? l : l.name))
      .filter(Boolean)
      .join(", ") || "none";
  const assignees = (issue.assignees ?? []).map((a) => a.login).join(", ") || "none";
  const lines = [
    `# GH-${issue.number}: ${issue.title.trim()}`,
    "",
    `- URL: ${issue.html_url}`,
    `- State: ${issue.state}`,
    `- Author: ${issue.user?.login ?? "unknown"}`,
    `- Labels: ${labels}`,
    `- Assignees: ${assignees}`,
    `- Created: ${issue.created_at}`,
    `- Updated: ${issue.updated_at}`,
    "",
    "## Body",
    "",
    issue.body?.trim() || "_No description._",
    "",
    "## Acceptance criteria review",
    "",
    renderReview(review),
    "",
  ];

  if (comments.length > 0) {
    lines.push("## Comments", "");
    for (const c of comments) {
      lines.push(
        `### ${c.user?.login ?? "unknown"} (${c.created_at})`,
        "",
        c.body?.trim() || "_Empty comment._",
        "",
      );
    }
  }
  return lines.join("\n");
}
