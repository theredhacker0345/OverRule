import type { InitProgressReport, MLCEngineInterface } from "@mlc-ai/web-llm";
import { AiError } from "./errors";
import { f32Variant } from "./models";

/* ---------------------------------------------------------------------------
   The local brain: MLC's WebLLM, running quantised weights on your own GPU
   through WebGPU. No key, no upload, no server — the weights are fetched once
   from the model CDN and kept in this browser's cache.

   The library itself is imported lazily, so nobody downloads a WebLLM runtime
   just to read the page.
--------------------------------------------------------------------------- */

export interface LocalProgress {
  /** 0–1. */
  progress: number;
  text: string;
}

export type ProgressFn = (p: LocalProgress) => void;

export interface LocalSupport {
  webgpu: boolean;
  shaderF16: boolean;
  adapterLabel: string;
  /** Human explanation when something is missing — safe to show the user. */
  reason: string;
}

/* ------------------------------- webgpu probe ----------------------------- */

interface GpuAdapterLike {
  features: { has(name: string): boolean };
  info?: { vendor?: string; architecture?: string; description?: string };
  requestAdapterInfo?: () => Promise<{
    vendor?: string;
    architecture?: string;
    description?: string;
  }>;
}

interface GpuLike {
  requestAdapter(options?: Record<string, unknown>): Promise<GpuAdapterLike | null>;
}

function gpuApi(): GpuLike | undefined {
  return (navigator as unknown as { gpu?: GpuLike }).gpu;
}

let supportProbe: Promise<LocalSupport> | null = null;

export function localSupport(): Promise<LocalSupport> {
  supportProbe ??= probeSupport();
  return supportProbe;
}

async function probeSupport(): Promise<LocalSupport> {
  const gpu = gpuApi();

  if (!gpu) {
    return {
      webgpu: false,
      shaderF16: false,
      adapterLabel: "",
      reason:
        "This browser doesn't offer WebGPU, so it can't run a model on your machine. Chrome or Edge 121+ on desktop, or Chrome on a recent Android phone, will.",
    };
  }

  let adapter: GpuAdapterLike | null = null;
  try {
    adapter = await gpu.requestAdapter();
  } catch {
    adapter = null;
  }

  if (!adapter) {
    return {
      webgpu: false,
      shaderF16: false,
      adapterLabel: "",
      reason:
        "WebGPU is there, but no compatible GPU answered. That usually means an old or blocked graphics driver.",
    };
  }

  const shaderF16 = adapter.features?.has?.("shader-f16") ?? false;

  let adapterLabel = "";
  try {
    const info =
      adapter.info ?? (adapter.requestAdapterInfo ? await adapter.requestAdapterInfo() : undefined);
    adapterLabel = [info?.vendor, info?.architecture || info?.description]
      .filter(Boolean)
      .join(" · ");
  } catch {
    adapterLabel = "";
  }

  return { webgpu: true, shaderF16, adapterLabel, reason: "" };
}

/** Picks the build this GPU can actually run. */
export function resolveRuntimeId(modelId: string, support: LocalSupport): string {
  if (!support.shaderF16 && modelId.includes("q4f16_1")) return f32Variant(modelId);
  return modelId;
}

/* -------------------------------- the engine ------------------------------ */

let engine: MLCEngineInterface | null = null;
let loadedId: string | null = null;
let inFlight: Promise<void> | null = null;
let inFlightId: string | null = null;

const webllm = () => import("@mlc-ai/web-llm");

/** The runtime id currently held in memory, or null. */
export function activeModelId(): string | null {
  return loadedId;
}

/** Fails early and clearly if this build of WebLLM doesn't ship the model. */
async function assertShipped(modelId: string): Promise<void> {
  const { prebuiltAppConfig } = await webllm();
  const shipped = prebuiltAppConfig.model_list.some((record) => record.model_id === modelId);
  if (!shipped) {
    throw new AiError(
      "This local model isn't part of the WebLLM build bundled with Overrule. Pick another one below.",
    );
  }
}

/**
 * Loads (and downloads, on first use) the model, keeping one engine alive for
 * the whole session. Concurrent callers share the same load rather than
 * starting two downloads.
 */
export async function ensureEngine(requestedId: string, onProgress?: ProgressFn): Promise<void> {
  const support = await localSupport();

  if (!support.webgpu) throw new AiError(support.reason);

  const runtimeId = resolveRuntimeId(requestedId, support);

  if (engine && loadedId === runtimeId) return;
  if (inFlight && inFlightId === runtimeId) return inFlight;

  inFlightId = runtimeId;
  inFlight = (async () => {
    await assertShipped(runtimeId);
    const { CreateMLCEngine } = await webllm();

    const initProgressCallback = (report: InitProgressReport) =>
      onProgress?.({
        progress: Number.isFinite(report.progress) ? report.progress : 0,
        text: report.text || "Loading the model…",
      });

    if (engine) {
      // Reuse the runtime, swap the weights.
      await engine.reload(runtimeId);
      loadedId = runtimeId;
      return;
    }

    engine = await CreateMLCEngine(runtimeId, { initProgressCallback });
    loadedId = runtimeId;
    onProgress?.({ progress: 1, text: "Model ready" });
  })();

  try {
    await inFlight;
  } finally {
    inFlight = null;
    inFlightId = null;
  }
}

export type CacheState = "cached" | "absent" | "unknown";

/** Is this model already sitting in this browser? */
export async function cacheState(...ids: string[]): Promise<CacheState> {
  try {
    const { hasModelInCache, prebuiltAppConfig } = await webllm();
    const hits = await Promise.all(ids.map((id) => hasModelInCache(id, prebuiltAppConfig)));
    return hits.some(Boolean) ? "cached" : "absent";
  } catch {
    return "unknown";
  }
}

/** Deletes the cached weights — both builds — and unloads them if they were running. */
export async function forgetModels(ids: string[]): Promise<void> {
  const { deleteModelAllInfoInCache, prebuiltAppConfig } = await webllm();

  await Promise.all(
    ids.map((id) =>
      deleteModelAllInfoInCache(id, prebuiltAppConfig).catch(() => undefined),
    ),
  );

  if (engine && loadedId && ids.some((id) => id === loadedId)) {
    await engine.unload().catch(() => undefined);
    engine = null;
    loadedId = null;
  }
}

/* --------------------------------- running -------------------------------- */

/**
 * One structured call on the local model. The JSON schema is handed to the
 * runtime as a grammar, so the reply is shaped by the decoder rather than
 * hoped for in prose.
 */
export async function runLocalJson(opts: {
  modelId: string;
  system: string;
  prompt: string;
  jsonSchema: Record<string, unknown>;
  maxTokens?: number;
  onProgress?: ProgressFn;
}): Promise<string> {
  await ensureEngine(opts.modelId, opts.onProgress);

  if (!engine) throw new AiError("The local model didn't finish loading. Try again.");

  // Every step is independent — never carry a previous step's KV cache into the next one.
  await engine.resetChat();

  const reply = await engine.chat.completions.create({
    messages: [
      { role: "system", content: opts.system },
      { role: "user", content: opts.prompt },
    ],
    temperature: 0.3,
    max_tokens: opts.maxTokens ?? 1400,
    response_format: {
      type: "json_object",
      schema: JSON.stringify(opts.jsonSchema),
    },
  });

  const text = reply?.choices?.[0]?.message?.content ?? "";

  if (!text.trim()) {
    throw new AiError(
      "The local model came back empty. Small models stall on long prompts — run that step again, or switch to Gemini for it.",
    );
  }

  return text;
}
