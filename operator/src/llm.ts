// Minimal Gemini client (REST generateContent with function calling).
// The key travels in a header, never in the URL, and is never logged.
export type Part =
  | { text: string }
  | { functionCall: { name: string; args?: Record<string, unknown> }; thoughtSignature?: string }
  | { functionResponse: { name: string; response: Record<string, unknown> } }
  | Record<string, unknown>;
export type Content = { role: "user" | "model"; parts: Part[] };

export interface Model {
  step(contents: Content[]): Promise<Content>;
}

export class GeminiModel implements Model {
  constructor(
    private readonly key: string,
    private readonly model: string,
    private readonly system: string,
    private readonly tools: unknown[],
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async step(contents: Content[]): Promise<Content> {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(this.model)}:generateContent`;
    for (let attempt = 1; ; attempt++) {
      const res = await this.fetchImpl(url, {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": this.key },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: this.system }] },
          contents,
          tools: [{ functionDeclarations: this.tools }],
          generationConfig: { temperature: 0 },
        }),
        signal: AbortSignal.timeout(60_000),
      });
      // Model calls have no side effects, so rate limits and 5xx are retried.
      if ((res.status === 429 || res.status >= 500) && attempt < 3) {
        await new Promise((r) => setTimeout(r, 2000 * attempt));
        continue;
      }
      if (!res.ok) throw new Error(`gemini status ${res.status}: ${(await res.text()).slice(0, 300)}`);
      const j = (await res.json()) as { candidates?: { content?: Content }[] };
      const c = j.candidates?.[0]?.content;
      if (!c?.parts) throw new Error("gemini returned no content");
      return { role: "model", parts: c.parts };
    }
  }
}
