export interface LlmRequest {
  system: string;
  user: string;
}

export interface LlmClient {
  readonly name: string;
  complete(request: LlmRequest): Promise<string>;
}
