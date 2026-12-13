import { DEFAULT_AI_CONFIG, type AiConfig, type ProviderId } from "./ai";
import { DEFAULT_LOCAL_MODEL } from "./models";
import { CLOUD_PROVIDER_IDS, isCloudProviderId, type CloudProviderId } from "./providers";

/* ---------------------------------------------------------------------------
   Where the AI choices live between visits.

   Keys are per provider and sit in this browser's local storage, under the name
   that provider has always used here — `overrule.gemini-key` and friends — so an
   existing Gemini key is picked up rather than asked for again. A key is only
   ever sent to the provider it belongs to.
--------------------------------------------------------------------------- */

const PROVIDER_STORAGE = "overrule.provider";
const LOCAL_MODEL_STORAGE = "overrule.local-model";

const KEY_STORAGE: Record<CloudProviderId, string> = {
  google: "overrule.gemini-key",
  openai: "overrule.openai-key",
  anthropic: "overrule.anthropic-key",
};

const MODEL_STORAGE: Record<CloudProviderId, string> = {
  google: "overrule.model.google",
  openai: "overrule.model.openai",
  anthropic: "overrule.model.anthropic",
};

/* Where earlier builds put things. Read once, so nobody loses a saved key. */
const LEGACY_PROVIDER = "gemini";
const LEGACY_KEY_STORAGE = "appealaid.gemini-key";

function read(storageKey: string): string {
  try {
    return localStorage.getItem(storageKey) ?? "";
  } catch {
    return "";
  }
}

function write(storageKey: string, value: string): void {
  try {
    if (value) localStorage.setItem(storageKey, value);
    else localStorage.removeItem(storageKey);
  } catch {
    // Private mode, or storage full. The app still works for this session.
  }
}

export function loadAiConfig(): AiConfig {
  const saved = read(PROVIDER_STORAGE);

  const provider: ProviderId =
    saved === "local"
      ? "local"
      : isCloudProviderId(saved)
        ? saved
        : saved === LEGACY_PROVIDER
          ? "google"
          : DEFAULT_AI_CONFIG.provider;

  const blank: Record<CloudProviderId, string> = { google: "", openai: "", anthropic: "" };
  const keys = { ...blank };
  const models = { ...blank };

  for (const id of CLOUD_PROVIDER_IDS) {
    keys[id] = read(KEY_STORAGE[id]);
    models[id] = read(MODEL_STORAGE[id]);
  }

  /* One-time read of the pre-rename key name, so a key already saved under it
     keeps working instead of being asked for again. */
  if (!keys.google) keys.google = read(LEGACY_KEY_STORAGE);

  return {
    provider,
    keys,
    models,
    localModelId: read(LOCAL_MODEL_STORAGE) || DEFAULT_LOCAL_MODEL,
  };
}

export function saveAiConfig(config: AiConfig): void {
  write(PROVIDER_STORAGE, config.provider);
  write(LOCAL_MODEL_STORAGE, config.localModelId);

  for (const id of CLOUD_PROVIDER_IDS) {
    write(KEY_STORAGE[id], config.keys[id].trim());
    write(MODEL_STORAGE[id], config.models[id].trim());
  }
}
