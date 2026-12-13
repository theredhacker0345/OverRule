import { AiError } from "./errors";
import { DEFAULT_LOCAL_MODEL, findLocalModel } from "./models";
import { cloudProvider } from "./providers";
import { modelLabel } from "./providerModels";
import { parseJsonObject, repair, shape, toJsonSchema } from "./schema";
import { runLocalJson, type ProgressFn } from "./webllm";
import type { CloudProviderId, ProviderId } from "./providers";

export type { CloudProviderId, ProviderId };

/* ---------------------------------------------------------------------------
   One door for every brain.

   The provider decides where the letter physically goes and how the call is
   shaped; the steps above never need to know which one ran. Every cloud provider
   is asked for its own model list at runtime, and everything it returns is
   repaired against the step's schema before the UI sees it — so a field a model
   skipped cannot break a view.
--------------------------------------------------------------------------- */

export interface AiConfig {
  provider: ProviderId;
  /** One key per cloud provider. Kept in this browser, sent to that provider only. */
  keys: Record<CloudProviderId, string>;
  /** The model picked from that provider's own list. Never a default we baked in. */
  models: Record<CloudProviderId, string>;
  /** Local only — a WebLLM prebuilt model id. */
  localModelId: string;
}

export interface StructuredRequest {
  system: string;
  prompt: string;
  /** A Gemini-style schema: uppercase types, `properties`, `items`, `required`. */
  schema: Record<string, unknown>;
  /** What this call is, for error copy — e.g. "the reviewer". */
  what: string;
  /** A preferred ceiling, where the provider needs or honours one. */
  maxTokens?: number;
}

export const DEFAULT_AI_CONFIG: AiConfig = {
  provider: "google",
  keys: { google: "", openai: "", anthropic: "" },
  models: { google: "", openai: "", anthropic: "" },
  localModelId: DEFAULT_LOCAL_MODEL,
};

/** The model in play, for pills and headings. */
export function providerName(config: AiConfig): string {
  if (config.provider === "local") {
    return findLocalModel(config.localModelId)?.label ?? "Local model";
  }

  const provider = cloudProvider(config.provider);
  const model = config.models[config.provider].trim();
  if (!model) return `${provider.short} — pick a model`;
  return modelLabel(config.provider, model) ?? model;
}

/** Who the letter is handed to, for the disclosure line. */
export function providerService(config: AiConfig): string {
  return config.provider === "local" ? "your own GPU" : cloudProvider(config.provider).service;
}

/**
 * What still has to be set up before a run can start, or null when it can. The
 * sentence is the useful part, so this returns the sentence.
 */
export function blockedReason(config: AiConfig): string | null {
  if (config.provider === "local") return null;

  const provider = cloudProvider(config.provider);

  if (!config.keys[config.provider].trim()) {
    return `Add your ${provider.label} API key in AI options below — or switch to a local model, which needs no key at all.`;
  }

  if (!config.models[config.provider].trim()) {
    return `Pick a model from the ${provider.label} list in AI options below. Overrule reads that list from ${provider.label} itself, and does not assume one for you.`;
  }

  return null;
}

export function configReady(config: AiConfig): boolean {
  return blockedReason(config) === null;
}

/* -------------------------------- the door -------------------------------- */

export async function runStructured<T>(
  config: AiConfig,
  request: StructuredRequest,
  onProgress?: ProgressFn,
): Promise<T> {
  return config.provider === "local"
    ? runLocal<T>(config, request, onProgress)
    : runCloud<T>(config, request);
}

async function runCloud<T>(config: AiConfig, request: StructuredRequest): Promise<T> {
  const blocked = blockedReason(config);
  if (blocked) throw new AiError(blocked);

  const providerId = config.provider as CloudProviderId;
  const provider = cloudProvider(providerId);
  const apiKey = config.keys[providerId].trim();
  const model = config.models[providerId].trim();
  const jsonSchema = toJsonSchema(request.schema) as Record<string, unknown>;

  try {
    const value = await provider.generate({
      apiKey,
      model,
      system: request.system,
      prompt: request.prompt,
      schema: request.schema,
      jsonSchema,
      /* Some providers only take a prose prompt, so they are shown the answer's
         skeleton rather than a schema. */
      skeleton: shape(jsonSchema, true),
      maxTokens: request.maxTokens,
      what: request.what,
    });

    return repair<T>(value, jsonSchema);
  } catch (error) {
    if (error instanceof AiError) throw error;
    throw new AiError(`${provider.label} could not be reached. Check your connection and try again.`);
  }
}

async function runLocal<T>(
  config: AiConfig,
  request: StructuredRequest,
  onProgress?: ProgressFn,
): Promise<T> {
  const jsonSchema = toJsonSchema(request.schema) as Record<string, unknown>;

  const prompt = `${request.prompt}

Reply with one JSON object and nothing else — no prose, no code fences. It must match this shape exactly, keeping the same keys:
${JSON.stringify(shape(jsonSchema, true), null, 2)}`;

  const raw = await runLocalJson({
    modelId: config.localModelId,
    system: request.system,
    prompt,
    jsonSchema,
    maxTokens: request.maxTokens,
    onProgress,
  });

  let value: unknown;
  try {
    value = parseJsonObject(raw, request.what);
  } catch {
    throw new AiError(
      `The local model's reply for ${request.what} wasn't usable JSON. That happens on long prompts with small models — run that step again, or switch to a cloud provider for it.`,
    );
  }

  return repair<T>(value, jsonSchema);
}
