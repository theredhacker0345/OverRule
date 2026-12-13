/* ---------------------------------------------------------------------------
   What a provider has to be able to do.

   A provider is one cloud that will accept a key from this browser. It knows how
   to ask its own API which models exist — no model name is written down anywhere
   in Overrule, because the ones we could type from memory are the ones that get
   retired — and how to make one structured-JSON call with whichever model the
   person picked.

   Every method throws `AiError` carrying a sentence a patient can act on, so the
   UI keeps exactly one error path.
--------------------------------------------------------------------------- */

export type CloudProviderId = "google" | "openai" | "anthropic";
export type ProviderId = CloudProviderId | "local";

export const CLOUD_PROVIDER_IDS: CloudProviderId[] = ["google", "openai", "anthropic"];

export function isCloudProviderId(value: string): value is CloudProviderId {
  return (CLOUD_PROVIDER_IDS as string[]).includes(value);
}

/** One model, exactly as the provider's own API listed it. */
export interface ProviderModel {
  /** The id to send back to the provider. */
  id: string;
  /** Human name, when the provider gives us one — otherwise the id. */
  label: string;
  /** A short second line: context window, retirement date. */
  note?: string;
  /** Unix seconds where the provider supplies one. Used for ordering only. */
  createdAt?: number;
}

export interface GenerateRequest {
  apiKey: string;
  /** The model the person picked, from this provider's own list. */
  model: string;
  system: string;
  prompt: string;
  /** The step's schema in Gemini's dialect (UPPERCASE type names). */
  schema: Record<string, unknown>;
  /** The same schema as standard JSON Schema. */
  jsonSchema: Record<string, unknown>;
  /** A filled-in blank of the right shape, for a provider that only takes prose. */
  skeleton: unknown;
  /** The caller's preferred ceiling, where the provider needs or wants one. */
  maxTokens?: number;
  /** What this call is, for error copy — e.g. "the reviewer". */
  what: string;
}

export interface CloudProvider {
  id: CloudProviderId;
  /** Full name, for headings and error copy. */
  label: string;
  /** One word, for tight spaces like the header pill. */
  short: string;
  /** Who physically receives the letter, for the disclosure line. */
  service: string;
  /** One honest line for the picker card. */
  blurb: string;
  keyLabel: string;
  keyPlaceholder: string;
  keyHelp: string;
  keyUrl: string;
  keyUrlLabel: string;
  /** Asks the provider which models this key can actually use. */
  listModels(apiKey: string): Promise<ProviderModel[]>;
  /**
   * One structured-JSON call. Returns the parsed value unvalidated — the caller
   * runs it through `repair` against the step's schema.
   */
  generate(request: GenerateRequest): Promise<unknown>;
}
