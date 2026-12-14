import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { StoryInput } from "../../contracts/workflow.js";
import { parseIssue, type GithubIssue } from "./issue-body.js";

const execFileAsync = promisify(execFile);

export async function loadGithubIssue(ref: string): Promise<StoryInput> {
  let stdout: string;
  try {
    const result = await execFileAsync(
      "gh",
      ["issue", "view", ref, "--json", "number,title,body,url"],
      { windowsHide: true, timeout: 30_000 },
    );
    stdout = result.stdout;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(
      `Could not read GitHub issue "${ref}". Authenticate the gh CLI, or pass --story with a local file. ${message}`,
    );
  }

  const issue = JSON.parse(stdout) as GithubIssue;
  return StoryInput.parse(parseIssue(issue));
}
