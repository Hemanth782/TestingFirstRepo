export const PIPELINE = [
  {
    stage: "intake",
    actor: "orchestrator",
    summary: "Load a local story file or a GitHub issue and validate the shared state contract.",
  },
  {
    stage: "requirement",
    actor: "requirement",
    summary: "Normalize acceptance criteria and flag ambiguity or gaps.",
  },
  {
    stage: "test-design",
    actor: "test-design",
    summary: "Design positive, negative, and boundary cases linked to those criteria.",
  },
  {
    stage: "test-review",
    actor: "human",
    summary: "Reviewer approves the test pack before any code is generated. Pass --approve-tests.",
  },
  {
    stage: "automation",
    actor: "automation",
    summary: "Produce Playwright TypeScript in a proposed package. Files stay inside the run folder.",
  },
  {
    stage: "code-review",
    actor: "human",
    summary: "Reviewer approves generated code before promotion. Pass --approve-code and --promote.",
  },
  {
    stage: "execution",
    actor: "execution",
    summary: "Run the Playwright suite and store the JSON result, HTML report path, and failures.",
  },
  {
    stage: "healing",
    actor: "healing",
    summary: "On failure, classify locator drift versus a real defect and propose a fix. Never apply it.",
  },
] as const;
