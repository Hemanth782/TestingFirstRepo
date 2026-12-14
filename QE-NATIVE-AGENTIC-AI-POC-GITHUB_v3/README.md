# QE-NATIVE-AGENTIC-AI-POC-GITHUB

Same QE-Native proof of concept as the Claude slice, with two changes the team asked for:

1. The model is **GitHub Copilot inside VS Code**, through the editor's language model API.
2. The workflow is started from a **run console panel** in VS Code.

Five agents still share one orchestrator. The demo target is still Swag Labs login at [https://www.saucedemo.com/](https://www.saucedemo.com/). Human approval is still required before generated code is kept, and a healing proposal is still never applied.

## What changed from the Claude project

| Claude project | This project |
| --- | --- |
| `ANTHROPIC_API_KEY` and the Anthropic messages API | GitHub Copilot signed in to VS Code |
| Browser page on `http://127.0.0.1:4173` | VS Code panel: **QE: Open Run Console** |
| Live run from the terminal | Live run from that panel only |

The stage order is unchanged:

```text
intake → requirement → test-design → test-review
      → automation → code-review → execution → healing
```

## How to run it

Use **Visual Studio Code** (not only a terminal). GitHub Copilot Chat must be installed, and the account must have a Copilot subscription.

1. Install [VS Code](https://code.visualstudio.com/).
2. Install the **GitHub Copilot Chat** extension and sign in.
3. Open this folder: `QE-NATIVE-AGENTIC-AI-POC-GITHUB`.
4. In a terminal at the folder root, once:

```bash
npm install
npx playwright install chromium
npm run compile
```

5. Press **F5**, or open Run and Debug and start **Run QE Console**. A second VS Code window opens with this extension loaded. That window is called the Extension Development Host.
6. In that window, open the Command Palette (`Ctrl+Shift+P`) and run **QE: Open Run Console**.
7. In the **Setup** panel, leave **End to end** selected and press **Run end to end**.

The run starts from that Setup panel. A terminal command does not call Copilot or Playwright. The one-time `npm install` above is only to prepare the folder.

The first **Live** run makes VS Code ask whether this extension may use Copilot. Allow it. If the account is not signed in, or Copilot Chat is missing, the panel shows that error and the previous result stays on screen.

Stop the extension by closing the Extension Development Host window.

## The panel

**Setup**

- **Story.** JSON files under `demo/stories/`. The included story is `demo/stories/swag-labs-login.json` (Sign in to Swag Labs, `SWAG-LOGIN-001`).
- **Dry run.** Walks every stage, writes prompts and `state.json`, and does not call Copilot or Playwright. Approval checkboxes stay recorded as pending.
- **Live.** Sends each agent prompt to GitHub Copilot, then stops at the first human gate that is not checked.
- **Approve test pack.** Lets the automation agent generate Playwright files. Same rule as `--approve-tests`.
- **Approve generated code.** Lets execution run the suite. Same rule as `--approve-code`.
- **Promote into the repo.** On a live run, after code is approved, copies files only into `tests/generated/` or `tests/pages/`.
- **Run workflow.** The button is the start. The panel waits until the run finishes.

**Pipeline.** Eight stages. Idle before a run. After a run: done, pending, or waiting. Test review and code review show pending or approved.

**What this run produced.** Requirement text, test cases, review notes, generated files, Playwright counts, a healing proposal, and the audit. A dry run has the audit and the pending gates. Copilot text appears only after a live run.

**Saved runs.** The latest 12 folders under `artifacts/runs/`. Click one to load its `state.json`.

## What Copilot actually does

The extension does not read a token from disk and does not call `api.anthropic.com`.

On a live **Run workflow** click it calls:

```ts
vscode.lm.selectChatModels({ vendor: "copilot" })
model.sendRequest(messages, {}, cancellationToken)
```

VS Code sends that request through the signed-in Copilot subscription. The extension prefers `gpt-4o`, then `gpt-4.1`, then `gpt-4o-mini`, then whatever Copilot model is available. The language model API accepts a user message, so the agent's system instructions are placed at the top of that user message.

Each model reply must still be JSON that matches the Zod contract in `src/contracts/workflow.ts`. A reply that does not match is sent back once for a correction, then the run stops.

## Live path, gate by gate

1. Live, neither approval checked. Copilot runs requirement and test design. The run stops at **test-review**. Automation does not start.
2. Live, **Approve test pack** checked. Automation generates files inside `artifacts/runs/<run-id>/`. The run stops at **code-review** unless code approval is also checked.
3. Both approvals checked. Execution runs `npx playwright test`. Results are copied to `playwright-results.json` in the run folder.
4. If execution does not pass, healing classifies the failure. A locator problem may include a patch. **Nothing applies that patch.**
5. **Promote into the repo** writes files only when the run is live, code review is approved, and every path is under `tests/generated/` or `tests/pages/`.

An approval from the panel is stored as decided by `vscode`.

## Files

```text
src/extension.ts           VS Code command and panel messages
src/llm/copilot.ts         Copilot language-model client
src/ui/catalog.ts          Story list and saved-run list
media/console.html         The panel layout
src/orchestrator           Same state machine as the POC
src/agents                 Requirement, test design, automation, execution, healing
src/contracts              Zod contracts
demo/stories               Swag Labs login story
tests                      Playwright smoke suite and page objects
artifacts/runs             One folder per run
```

## Terminal commands that remain

These do not call Copilot. Use them for a dry run or for the hand-written smoke suite.

```bash
npm run compile
npm run typecheck
npm run test:unit
npm run dry-run
npm run test:smoke
npm run workflow -- show --run <run-id>
```

A terminal command without `--dry-run` stops and tells you to open the VS Code panel. That is deliberate: Copilot consent has to start from a user action inside VS Code.

## Limits

- Requires VS Code plus GitHub Copilot Chat and a Copilot subscription for a live run.
- Dry run needs neither.
- The panel is inside VS Code. There is no separate localhost website in this project.
- Stories on the panel come from `demo/stories/*.json`.
- The page waits until the run finishes. It does not stream tokens.
- Approvals are chosen before the run starts.
- Healing cannot apply a fix.
- Leave **Promote into the repo** unchecked for a review demo.

The review note with the same steps is `docs/run-console.md`.
