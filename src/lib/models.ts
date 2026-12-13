/* ---------------------------------------------------------------------------
   The local model Overrule runs itself, in the browser, with no key and nothing
   leaving the device.

   We ship the smallest build in the WebLLM catalogue on purpose: ~400 MB, runs on
   integrated graphics, and the keyless option stays one click away for anyone.
   The id below was checked against @mlc-ai/web-llm's own prebuiltAppConfig
   (v0.2.89) instead of typed from memory, and the runtime re-checks it before
   loading — if a future library version drops the model, the UI says so instead
   of failing halfway through a download.

   Size is the approximate weight download on first use.
--------------------------------------------------------------------------- */

export interface LocalModel {
  /** WebLLM prebuilt model id (the q4f16_1 build). */
  id: string;
  label: string;
  params: string;
  downloadMb: number;
  contextTokens: number;
  /** Who this one is for, in one line. */
  fit: string;
  /** The honest quality caveat. Small models are small. */
  caveat: string;
  recommended?: boolean;
}

export const LOCAL_MODELS: LocalModel[] = [
  {
    id: "Qwen2.5-0.5B-Instruct-q4f16_1-MLC",
    label: "Qwen2.5 0.5B",
    params: "0.5B",
    downloadMb: 400,
    contextTokens: 4096,
    fit: "The lightest build there is — smallest download, and it runs on integrated graphics and phones.",
    caveat:
      "Half a billion parameters: it reads a notice and fills the fields, then drafts a shorter, blunter letter than the cloud does. Check every date and code yourself.",
    recommended: true,
  },
];

export const DEFAULT_LOCAL_MODEL = "Qwen2.5-0.5B-Instruct-q4f16_1-MLC";

/**
 * WebLLM ships two builds of the same weights: `q4f16_1` uses half-precision
 * shaders and is smaller and faster, `q4f32_1` works on GPUs without the
 * `shader-f16` feature. Same model, wider numbers.
 */
export function f32Variant(modelId: string): string {
  return modelId.replace("q4f16_1", "q4f32_1");
}

/** Identity of a model with the quantisation stripped, so variants compare equal. */
export function baseModelId(modelId: string): string {
  return modelId.replace(/-(?:q0f16|q0f32|q3f16_1|q4f16_1|q4f32_1)-MLC$/, "");
}

export function findLocalModel(modelId: string): LocalModel | undefined {
  const base = baseModelId(modelId);
  return LOCAL_MODELS.find((model) => baseModelId(model.id) === base);
}

export function formatMb(mb: number): string {
  return mb >= 1024 ? `${(mb / 1024).toFixed(1)} GB` : `${Math.round(mb)} MB`;
}

export function formatTokens(tokens: number): string {
  return `${Math.round(tokens / 1024)}k`;
}
