# Run console — GitHub Copilot in VS Code

**Project folder:** `QE-NATIVE-AGENTIC-AI-POC-GITHUB`  
**Status:** Ready for the team to try.  
**Model:** GitHub Copilot, through VS Code. This project does not call Claude and does not use `ANTHROPIC_API_KEY`.

## What this is

The QE pipeline is the same five-agent path: intake, requirement, test design, test review, automation, code review, execution, healing. The demo story is still Swag Labs login.

The run screen is a panel inside VS Code. The command is **QE: Open Run Console**. Pressing **Run workflow** calls the existing `runWorkflow` function. A live run passes a Copilot client into that function. A dry run does not.

## How to open it

1. Install Visual Studio Code.
2. Install **GitHub Copilot Chat** and sign in with a Copilot subscription.
3. Open the folder `QE-NATIVE-AGENTIC-AI-POC-GITHUB`.
4. Install dependencies once:

```bash
npm install
npx playwright install chromium
npm run compile
```

5. Press **F5**. A second window opens (Extension Development Host) with this extension loaded.
6. In that window, `Ctrl+Shift+P`, then **QE: Open Run Console**.
7. In **Setup**, leave **End to end** selected and press **Run end to end**.

The workflow starts from that Setup panel. Do not start Copilot or Playwright from a terminal.

Close the Extension Development Host window to stop it.

## Controls

| Control | What it does |
| --- | --- |
| Story | A JSON file under `demo/stories/`. Included story: Sign in to Swag Labs, `SWAG-LOGIN-001`, https://www.saucedemo.com. |
| Dry run | Records every stage. Copilot is not called. Playwright does not start. Both review gates stay pending. |
| Live | Calls GitHub Copilot, then stops at the first approval box that is unchecked. |
| Approve test pack | Lets automation generate Playwright files. |
| Approve generated code | Lets execution run the suite. |
| Promote into the repo | On a live, code-approved run, copies files only into `tests/generated/` or `tests/pages/`. |
| Run workflow | Starts the run. The panel waits until it finishes. |
| Saved runs | Opens `artifacts/runs/<run-id>/state.json` for one of the latest 12 runs. |

## How Copilot is called

Only after a live **Run workflow** click, and only inside VS Code:

```ts
const models = await vscode.lm.selectChatModels({ vendor: "copilot" });
const response = await model.sendRequest(messages, {}, cancellationToken);
```

VS Code shows a permission prompt the first time. The extension does not read a Copilot token from disk. It prefers `gpt-4o`, then `gpt-4.1`, then `gpt-4o-mini`, then the first Copilot model the editor returns.

The language model API takes a user message. The agent instructions are placed at the top of that message. The reply must be JSON matching `src/contracts/workflow.ts`. One correction attempt is allowed. A second mismatch stops the run.

## What a dry run shows

Stage `complete`. Test review and code review both **pending**, including when the boxes were checked. The audit lists intake, requirement, test design, both human gates, automation, execution skipped, healing, and complete. Prompt files are under `artifacts/runs/<run-id>/prompts/`.

## What a live run does

1. Neither box checked: Copilot runs requirement and test design, then the run stops at test review.
2. Approve test pack: automation writes a package inside the run folder, then the run stops at code review unless code is also approved.
3. Both boxes checked: Playwright runs. Failures go to healing.
4. Healing can classify a failure and, for locator drift, propose a patch. The patch is not applied.
5. Promote copies files only for a live approved package, and only under `tests/generated/` or `tests/pages/`.

Approvals from the panel are stored as decided by `vscode`.

## Where the code lives

| Piece | File |
| --- | --- |
| VS Code command and panel | `src/extension.ts` |
| Copilot client | `src/llm/copilot.ts` |
| Panel markup | `media/console.html` |
| Orchestrator | `src/orchestrator/workflow.ts` |
| Launch in VS Code | `.vscode/launch.json` (`Run QE Console`) |

## Limits

- A live run needs VS Code, GitHub Copilot Chat, and a Copilot subscription.
- A dry run needs none of those.
- There is no localhost website in this project. The screen is the VS Code panel.
- The terminal can dry-run (`npm run dry-run`). A terminal command without `--dry-run` tells you to open the panel, because Copilot permission has to start from a click in VS Code.
- GitHub issue intake from the terminal is also a dry run: `npm run workflow -- run --issue <number> --dry-run`.
- The panel does not stream tokens.
- Healing cannot apply a fix. Leave Promote unchecked for a review demo.

## Decision this folder is ready for

Try the dry run from **QE: Open Run Console**. A live walkthrough needs the Copilot sign-in and Chromium (`npx playwright install chromium`) before execution.
