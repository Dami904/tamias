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
  private readonly models: string[];

  // model may be a comma-separated list: later ones are fallbacks used when
  // an earlier one stays overloaded (429/5xx) after retries.
  constructor(
    private readonly key: string,
    model: string,
    private readonly system: string,
    private readonly tools: unknown[],
    private readonly fetchImpl: typeof fetch = fetch,
    private readonly backoffMs = 2000,
  ) {
    this.models = model
      .split(",")
      .map((m) => m.trim())
      .filter(Boolean);
  }

  async step(contents: Content[]): Promise<Content> {
    let last: Error = new Error("no model configured");
    for (const m of this.models) {
      try {
        return await this.stepWith(m, contents);
      } catch (e) {
        last = e as Error;
        if (!/gemini status (429|5\d\d)/.test(last.message)) throw last;
      }
    }
    throw last;
  }

  private async stepWith(model: string, contents: Content[]): Promise<Content> {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    for (let attempt = 1; ; attempt++) {
      let res: Response;
      try {
        res = await this.fetchImpl(url, {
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
      } catch (e) {
        // Timeout or network error: same treatment as a 503.
        if (attempt < 5) {
          await new Promise((r) => setTimeout(r, this.backoffMs * attempt));
          continue;
        }
        throw new Error(`gemini status 503: request failed (${(e as Error).name})`);
      }
      // Model calls have no side effects, so rate limits and 5xx are retried.
      if ((res.status === 429 || res.status >= 500) && attempt < 5) {
        await new Promise((r) => setTimeout(r, this.backoffMs * attempt));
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
