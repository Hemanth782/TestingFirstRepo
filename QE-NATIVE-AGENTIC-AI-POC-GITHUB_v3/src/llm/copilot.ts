import * as vscode from "vscode";
import type { LlmClient, LlmRequest } from "./client.js";

const preferredFamilies = ["gpt-4o", "gpt-4.1", "gpt-4o-mini", "gpt-4"];

export async function createCopilotClient(
  token: vscode.CancellationToken,
): Promise<LlmClient> {
  const models = await vscode.lm.selectChatModels({ vendor: "copilot" });
  if (models.length === 0) {
    throw new Error(
      "No GitHub Copilot chat model is available. Install GitHub Copilot Chat, sign in, and allow this extension when VS Code asks for language-model permission.",
    );
  }

  const model = chooseModel(models);
  return {
    name: `github-copilot:${model.family || model.id}`,
    async complete(request: LlmRequest): Promise<string> {
      const prompt = [
        "You are the model for one QE agent. Follow the instructions and return only what they ask for.",
        "",
        request.system,
        "",
        request.user,
      ].join("\n");

      let response: vscode.LanguageModelChatResponse;
      try {
        response = await model.sendRequest(
          [vscode.LanguageModelChatMessage.User(prompt)],
          {},
          token,
        );
      } catch (error) {
        if (error instanceof vscode.LanguageModelError) {
          throw new Error(`GitHub Copilot request failed (${error.code}): ${error.message}`);
        }
        throw error;
      }

      let text = "";
      for await (const chunk of response.text) {
        text += chunk;
      }
      const trimmed = text.trim();
      if (!trimmed) throw new Error("GitHub Copilot returned an empty response.");
      return trimmed;
    },
  };
}

function chooseModel(models: readonly vscode.LanguageModelChat[]): vscode.LanguageModelChat {
  for (const family of preferredFamilies) {
    const match = models.find(
      (model) => model.family === family || model.id.toLowerCase().includes(family),
    );
    if (match) return match;
  }
  return models[0];
}

export function copilotChatInstalled(): boolean {
  return Boolean(
    vscode.extensions.getExtension("GitHub.copilot-chat") ||
      vscode.extensions.getExtension("GitHub.copilot"),
  );
}
