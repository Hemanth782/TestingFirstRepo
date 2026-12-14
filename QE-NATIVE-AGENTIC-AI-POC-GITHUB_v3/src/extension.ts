import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import * as vscode from "vscode";
import { QE_AGENTS, knownAgent, runCollated } from "./agents/all-agents.js";
import { PIPELINE } from "./orchestrator/pipeline.js";
import { loadState } from "./orchestrator/run-store.js";
import { runWorkflow } from "./orchestrator/workflow.js";
import { copilotChatInstalled, createCopilotClient } from "./llm/copilot.js";
import {
  consoleHtmlPath,
  listRunSummaries,
  listStories,
  runIdPattern,
  storyPathPattern,
} from "./ui/catalog.js";

interface PanelMessage {
  type?: string;
  id?: string;
  story?: string;
  dryRun?: boolean;
  endToEnd?: boolean;
  agents?: string[];
  approveTests?: boolean;
  approveCode?: boolean;
  promote?: boolean;
  headed?: boolean;
  runId?: string;
}

export function activate(context: vscode.ExtensionContext): void {
  context.subscriptions.push(
    vscode.commands.registerCommand("qeNative.openConsole", () => {
      void openConsole(context);
    }),
  );
}

export function deactivate(): void {
  // The panel disposes its own cancellation source.
}

async function openConsole(context: vscode.ExtensionContext): Promise<void> {
  const panel = vscode.window.createWebviewPanel(
    "qeNativeConsole",
    "QE Run Console",
    vscode.ViewColumn.One,
    {
      enableScripts: true,
      retainContextWhenHidden: true,
      localResourceRoots: [vscode.Uri.file(context.extensionPath)],
    },
  );

  const cancellation = new vscode.CancellationTokenSource();
  panel.onDidDispose(() => cancellation.cancel(), null, context.subscriptions);
  context.subscriptions.push(panel, cancellation);

  const raw = await readFile(consoleHtmlPath(), "utf8");
  panel.webview.html = renderHtml(raw);

  panel.webview.onDidReceiveMessage(
    (message: PanelMessage) => {
      void handleMessage(panel, message, cancellation.token);
    },
    null,
    context.subscriptions,
  );
}

async function handleMessage(
  panel: vscode.WebviewPanel,
  message: PanelMessage,
  token: vscode.CancellationToken,
): Promise<void> {
  try {
    if (message.type === "ready" || message.type === "list") {
      await postCatalog(panel);
      return;
    }

    if (message.type === "open") {
      const runId = message.runId ?? "";
      if (!runIdPattern.test(runId)) {
        throw new Error("That run id is not a local artifact id.");
      }
      reply(panel, message.id, { state: await loadState(runId) });
      return;
    }

    if (message.type === "run") {
      const story = message.story ?? "";
      if (!storyPathPattern.test(story)) {
        throw new Error("Choose a story JSON file under demo/stories.");
      }
      const dryRun = message.dryRun !== false && !message.endToEnd;
      const agents = (message.agents ?? []).filter(knownAgent);
      const onlyPlaywright = !dryRun && !message.endToEnd && agents.length === 1 && agents[0] === "execution";
      const llm = dryRun || onlyPlaywright ? undefined : await createCopilotClient(token);
      const shared = {
        storyPath: story,
        dryRun,
        approveTests: Boolean(message.approveTests),
        approveCode: Boolean(message.approveCode),
        promote: Boolean(message.promote),
        headed: Boolean(message.headed),
        decidedBy: "vscode" as const,
        llm,
      };
      const state =
        !dryRun && (message.endToEnd || agents.length > 0)
          ? await runCollated({
              ...shared,
              agents: message.endToEnd ? QE_AGENTS.map((agent) => agent.id) : agents,
            })
          : await runWorkflow(shared);
      reply(panel, message.id, { state });
      await postCatalog(panel);
      return;
    }
  } catch (error) {
    const text = error instanceof Error ? error.message : String(error);
    reply(panel, message.id, { error: text });
  }
}

async function postCatalog(panel: vscode.WebviewPanel): Promise<void> {
  await panel.webview.postMessage({
    type: "meta",
    pipeline: PIPELINE,
    agents: QE_AGENTS,
    stories: await listStories(),
    copilotInstalled: copilotChatInstalled(),
  });
  await panel.webview.postMessage({
    type: "runs",
    runs: await listRunSummaries(),
  });
}

function reply(
  panel: vscode.WebviewPanel,
  id: string | undefined,
  body: { state?: unknown; error?: string },
): void {
  void panel.webview.postMessage({ type: "result", id, ...body });
}

function renderHtml(raw: string): string {
  const nonce = randomBytes(16).toString("hex");
  return raw.replaceAll("{{nonce}}", nonce);
}
