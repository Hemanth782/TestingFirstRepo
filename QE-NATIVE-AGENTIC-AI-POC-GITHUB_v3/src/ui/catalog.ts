import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { repoRoot } from "../config.js";
import { StoryInput } from "../contracts/workflow.js";
import { loadState, runsRoot } from "../orchestrator/run-store.js";

export const storyPathPattern = /^demo\/stories\/[a-z0-9][a-z0-9-]*\.json$/;
export const runIdPattern = /^run-\d{8}-\d{6}-[a-z0-9]{4}$/;

export async function listStories(): Promise<Array<{ path: string; story: StoryInput }>> {
  const dir = path.join(repoRoot(), "demo", "stories");
  const names = (await readdir(dir)).filter((name) => name.endsWith(".json")).sort();
  const stories = [];
  for (const name of names) {
    const relative = `demo/stories/${name}`;
    if (!storyPathPattern.test(relative)) continue;
    const raw = JSON.parse(await readFile(path.join(dir, name), "utf8")) as unknown;
    stories.push({ path: relative, story: StoryInput.parse(raw) });
  }
  return stories;
}

export async function listRunSummaries(): Promise<
  Array<{
    runId: string;
    createdAt: string;
    stage: string;
    dryRun: boolean;
    title: string;
    storyId: string;
    testApproval: string | null;
    codeApproval: string | null;
    execution: string | null;
  }>
> {
  const root = runsRoot();
  if (!existsSync(root)) return [];
  const names = await readdir(root);
  const runs = [];
  for (const name of names) {
    if (!runIdPattern.test(name)) continue;
    try {
      const state = await loadState(name);
      runs.push({
        runId: state.runId,
        createdAt: state.createdAt,
        stage: state.stage,
        dryRun: state.dryRun,
        title: state.story.title,
        storyId: state.story.id,
        testApproval: state.testApproval?.status ?? null,
        codeApproval: state.codeApproval?.status ?? null,
        execution: state.execution?.status ?? null,
      });
    } catch {
      // A partial artifact should not blank the console.
    }
  }
  runs.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return runs.slice(0, 12);
}

export function consoleHtmlPath(): string {
  return path.join(repoRoot(), "media", "console.html");
}
