import type { ZodType } from "zod";
import type { LlmClient, LlmRequest } from "./client.js";

export function extractJson(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const source = (fenced?.[1] ?? text).trim();
  const start = source.indexOf("{");
  const end = source.lastIndexOf("}");
  if (start === -1 || end <= start) {
    throw new Error("Model response did not contain a JSON object.");
  }
  return JSON.parse(source.slice(start, end + 1)) as unknown;
}

export async function completeJson<T>(
  llm: LlmClient,
  request: LlmRequest,
  schema: ZodType<T>,
): Promise<T> {
  let correction = "";
  let lastError = "unknown validation error";

  for (let attempt = 1; attempt <= 2; attempt += 1) {
    const text = await llm.complete({
      system: `${request.system}\n\nReturn one JSON object only. Do not wrap it in markdown.`,
      user: correction ? `${request.user}\n\n${correction}` : request.user,
    });
    try {
      return schema.parse(extractJson(text));
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
      correction = `The previous JSON failed schema validation:\n${lastError}\nReturn a corrected JSON object only.`;
    }
  }

  throw new Error(`Model output did not match the contract: ${lastError}`);
}
