import { GoogleGenAI, ThinkingLevel, type Schema } from '@google/genai';

export const GEMINI_MODEL = 'gemini-4-hydrogen';
export const GEMINI_FALLBACK_MODEL = 'gemini-3.1-flash-lite';

let cachedProbe: { timestamp: number; result: GeminiStatus } | null = null;

export interface GeminiStatus {
  reachable: boolean;
  configuredModel: string;
  keyConfigured: boolean;
  error?: string;
}

function getApiKey(): string | null {
  const key = (process.env.GEMINI_API_KEY || '').trim();
  if (!key || key === 'MY_GEMINI_API_KEY') return null;
  return key;
}

export function getGeminiClient(): GoogleGenAI {
  const apiKey = getApiKey();
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Add your Google Gemini API key in Settings > Secrets (or .env).'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function isRateLimitOrUnavailable(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err || '');
  return (
    raw.includes('RESOURCE_EXHAUSTED') ||
    raw.includes('429') ||
    raw.includes('UNAVAILABLE') ||
    raw.includes('503')
  );
}

export function formatGeminiError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || 'Unknown Gemini API error');
  if (raw.includes('GEMINI_API_KEY is not configured')) {
    return raw;
  }
  if (
    raw.includes('PERMISSION_DENIED') ||
    raw.includes('403') ||
    raw.includes('API_KEY_INVALID') ||
    raw.includes('API key not valid')
  ) {
    return 'Gemini API key is invalid or unauthorized. Please check GEMINI_API_KEY in Settings > Secrets.';
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return 'Gemini free-tier rate limit or quota reached. Please wait a moment and try again.';
  }
  if (raw.includes('NOT_FOUND') || raw.includes('404')) {
    return `Gemini model "${GEMINI_MODEL}" was not found or is unavailable for this API key.`;
  }
  return `Gemini API call failed: ${raw}`;
}

async function withRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient =
        msg.includes('503') ||
        msg.includes('500') ||
        msg.includes('ECONNRESET') ||
        msg.includes('ETIMEDOUT') ||
        msg.includes('fetch failed');
      if (!isTransient || attempt === maxRetries) {
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 600 * Math.pow(2, attempt)));
    }
  }
  throw lastErr;
}

function extractJsonPayload(raw: string): string {
  let text = raw.trim();
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced && fenced[1]) {
    text = fenced[1].trim();
  }
  const firstObj = text.indexOf('{');
  const firstArr = text.indexOf('[');
  let start = -1;
  if (firstObj !== -1 && firstArr !== -1) {
    start = Math.min(firstObj, firstArr);
  } else {
    start = firstObj !== -1 ? firstObj : firstArr;
  }
  if (start > 0) {
    text = text.slice(start);
  }
  const lastObj = text.lastIndexOf('}');
  const lastArr = text.lastIndexOf(']');
  const end = Math.max(lastObj, lastArr);
  if (end !== -1 && end < text.length - 1) {
    text = text.slice(0, end + 1);
  }
  return text.trim();
}

async function generateWithFreeTierFallback<T>(
  runner: (modelName: string) => Promise<{ value: T; model: string }>
): Promise<{ value: T; model: string }> {
  try {
    return await runner(GEMINI_MODEL);
  } catch (primaryErr) {
    if (isRateLimitOrUnavailable(primaryErr)) {
      return await runner(GEMINI_FALLBACK_MODEL);
    }
    throw primaryErr;
  }
}

export async function checkGeminiStatus(forceProbe = false): Promise<GeminiStatus> {
  const apiKey = getApiKey();
  if (!apiKey) {
    return {
      reachable: false,
      configuredModel: GEMINI_MODEL,
      keyConfigured: false,
      error: 'GEMINI_API_KEY is not set. Configure it in Settings > Secrets.',
    };
  }

  const cacheTtl = cachedProbe?.result.reachable ? 300_000 : 15_000;
  if (!forceProbe && cachedProbe && Date.now() - cachedProbe.timestamp < cacheTtl) {
    return cachedProbe.result;
  }

  try {
    const ai = getGeminiClient();
    const { value: text, model } = await generateWithFreeTierFallback(async (modelName) => {
      const response = await withRetry(
        () =>
          ai.models.generateContent({
            model: modelName,
            contents: 'Reply with OK.',
            config: {
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            },
          }),
        1
      );
      return { value: (response.text || '').trim(), model: modelName };
    });

    const result: GeminiStatus = {
      reachable: Boolean(text),
      configuredModel: model,
      keyConfigured: true,
      error: text ? undefined : 'Gemini API returned an empty response.',
    };
    cachedProbe = { timestamp: Date.now(), result };
    return result;
  } catch (err) {
    const result: GeminiStatus = {
      reachable: false,
      configuredModel: GEMINI_MODEL,
      keyConfigured: true,
      error: formatGeminiError(err),
    };
    cachedProbe = { timestamp: Date.now(), result };
    return result;
  }
}

export async function generateGeminiText(params: {
  systemInstruction: string;
  contents: string;
  thinkingLevel?: ThinkingLevel;
}): Promise<{ text: string; model: string }> {
  const ai = getGeminiClient();
  try {
    const { value: text, model } = await generateWithFreeTierFallback(async (modelName) => {
      const response = await withRetry(() =>
        ai.models.generateContent({
          model: modelName,
          contents: params.contents,
          config: {
            systemInstruction: params.systemInstruction,
            ...(params.thinkingLevel ? { thinkingConfig: { thinkingLevel: params.thinkingLevel } } : {}),
          },
        })
      );
      const out = (response.text ?? '').trim();
      if (!out) {
        throw new Error('Gemini returned an empty response.');
      }
      return { value: out, model: modelName };
    });

    cachedProbe = {
      timestamp: Date.now(),
      result: { reachable: true, configuredModel: model, keyConfigured: true },
    };
    return { text, model };
  } catch (err) {
    throw new Error(formatGeminiError(err));
  }
}

export async function generateGeminiJson<T>(params: {
  systemInstruction: string;
  contents: string;
  responseSchema: Schema;
  thinkingLevel?: ThinkingLevel;
}): Promise<{ data: T; model: string }> {
  const ai = getGeminiClient();
  try {
    const { value: parsed, model } = await generateWithFreeTierFallback(async (modelName) => {
      const response = await withRetry(() =>
        ai.models.generateContent({
          model: modelName,
          contents: params.contents,
          config: {
            systemInstruction: params.systemInstruction,
            responseMimeType: 'application/json',
            responseSchema: params.responseSchema,
            ...(params.thinkingLevel ? { thinkingConfig: { thinkingLevel: params.thinkingLevel } } : {}),
          },
        })
      );

      const raw = (response.text ?? '').trim();
      if (!raw) {
        throw new Error('Gemini returned an empty JSON response.');
      }
      const cleanJson = extractJsonPayload(raw);
      return { value: JSON.parse(cleanJson) as T, model: modelName };
    });

    cachedProbe = {
      timestamp: Date.now(),
      result: { reachable: true, configuredModel: model, keyConfigured: true },
    };
    return { data: parsed, model };
  } catch (err) {
    throw new Error(formatGeminiError(err));
  }
}

export async function embedGeminiTexts(
  texts: string[]
): Promise<{ vectors: number[][]; model: string; source: 'gemini-embedding-2' | 'local-lexical' }> {
  const cleanTexts = texts.map((t) => t.trim() || 'empty');
  const apiKey = getApiKey();
  if (apiKey) {
    try {
      const ai = getGeminiClient();
      const vectors = await Promise.all(
        cleanTexts.slice(0, 12).map(async (text) => {
          const result = await ai.models.embedContent({
            model: 'gemini-embedding-2',
            contents: text,
          });
          const values = result.embeddings?.[0]?.values;
          if (!Array.isArray(values) || values.length === 0) {
            throw new Error('Empty embedding vector returned.');
          }
          return values;
        })
      );
      if (vectors.length === cleanTexts.length) {
        return { vectors, model: 'gemini-embedding-2', source: 'gemini-embedding-2' };
      }
    } catch {
      // Fall back cleanly to deterministic hashed token vectors when embedding quota is constrained
    }
  }

  const DIMS = 128;
  const vectors = cleanTexts.map((text) => {
    const vec = new Array<number>(DIMS).fill(0);
    const tokens = text
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length >= 2);
    for (const tok of tokens) {
      let hash = 2166136261;
      for (let i = 0; i < tok.length; i++) {
        hash ^= tok.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
      }
      const idx = Math.abs(hash) % DIMS;
      vec[idx] += 1;
    }
    const norm = Math.sqrt(vec.reduce((sum, v) => sum + v * v, 0)) || 1;
    return vec.map((v) => v / norm);
  });

  return { vectors, model: 'local-lexical-128d', source: 'local-lexical' };
}
