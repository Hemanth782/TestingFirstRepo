# Architecture

Five agents share one workflow state. The orchestrator is the only component that moves that state forward, writes the audit trail, and decides whether a file may leave the run folder.

```mermaid
flowchart LR
  story[GitHub issue or story file]
  req[Requirement]
  design[Test design]
  reviewTests[Test review]
  auto[Automation]
  reviewCode[Code review]
  exec[Execution]
  heal[Healing]
  story --> req --> design --> reviewTests --> auto --> reviewCode --> exec --> heal
```

## Agents

| Agent | Input | Output | Side effect |
| --- | --- | --- | --- |
| Requirement | Story title, description, acceptance criteria | Normalized criteria, gaps, risks | None |
| Test design | Story plus requirement analysis | Positive, negative, and boundary cases with criterion ids | None. Coverage is recalculated from the links. |
| Automation | Approved test pack | Playwright files under `tests/generated` or `tests/pages` | Writes only inside the run folder until promotion |
| Execution | The Playwright project | Pass, fail, or blocked, plus failures | Runs the suite. Copies `test-results/results.json` into the run folder. |
| Healing | Execution failures | Classification, confidence, and an optional locator patch | Proposal only. `apply` is always false. |

A locator proposal is the only classification allowed to carry a code change. An application defect, a bad assertion, an environment problem, or an ambiguous target is reported and left failing. The inventory URL and the product list are the login postcondition. A click on Login is not treated as success by itself.

## State and evidence

Each run creates `artifacts/runs/<run-id>/`:

- `state.json` — validated workflow state and append-only audit
- `prompts/` — the exact system and user prompt sent, or prepared, for each model agent
- `playwright-results.json` — copied when execution runs
- `promoted-files.json` — present only after an approved promotion

Contracts live in `src/contracts/workflow.ts`. Zod parses every model response and every saved state, so a drifted payload stops the run instead of being stored as success.

## Gates

| Gate | Flag | What it unlocks |
| --- | --- | --- |
| test-pack | `--approve-tests` | Automation agent |
| generated-code | `--approve-code` | Execution of the approved path |
| healing-fix | none in this POC | Recorded as pending. Nothing in the service applies the patch. |

`--promote` copies an approved package into the repo. Paths must stay under `tests/generated/` or `tests/pages/`. Any other path, including `..`, is rejected.

A dry run records both review gates as pending and still walks the later stages so the prompts and audit exist. A live run stops at the first pending gate.

## Runtime

- Node.js 20 and TypeScript for the service, the tests, and the VS Code extension
- Playwright, Chromium, page objects, and fixtures for Swag Labs
- GitHub Copilot through VS Code's language model API (`vscode.lm`, vendor `copilot`) when a live run is started from the run console
- GitHub Issues through the `gh` CLI when the terminal `--issue` path is used
- GitHub Actions for the smoke suite and a dispatchable dry run

The extension prefers a Copilot model in this order when it is signed in: `gpt-4o`, `gpt-4.1`, `gpt-4o-mini`, then the first Copilot model VS Code returns. There is no Anthropic API key in this project.

## Swag Labs login

The hand-written smoke suite proves the framework the later agents generate into:

- `standard_user` / `secret_sauce` opens `/inventory.html` and the product list
- `locked_out_user` / `secret_sauce` shows the locked-out error and stays on the login page

Selectors use the `data-test` attributes published by Swag Labs. `playwright.config.ts` sets `testIdAttribute` to `data-test`.

## Later product work

`QE: Open Run Console` opens a panel inside VS Code. The panel calls `runWorkflow`. A live run injects a GitHub Copilot client built with `vscode.lm.selectChatModels({ vendor: "copilot" })`. A dry run does not call Copilot. The customer product UI, Jira connector, PostgreSQL, vector retrieval, and the planning, test-data, defect, and release agents are still outside this service.
