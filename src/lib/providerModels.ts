import { useEffect, useState } from "react";
import { describeAiFailure } from "./errors";
import { cloudProvider } from "./providers";
import type { CloudProviderId, ProviderModel } from "./providers";

/* ---------------------------------------------------------------------------
   The model lists, as each provider reported them.

   Nothing here is a curated list — every entry came from the provider's own
   `/models` endpoint for the key currently in the box. The cache exists so a
   reload doesn't spend a round trip, and it is tagged with a fingerprint of the
   key that fetched it: change the key and the list is treated as stale rather
   than shown as if it still applied. The fingerprint is a length and the last
   four characters, which is enough to notice a change and not the key itself.
--------------------------------------------------------------------------- */

const PREFIX = "overrule.models.";

interface Cache {
  tag: string;
  at: number;
  models: ProviderModel[];
}

const memory: Partial<Record<CloudProviderId, Cache>> = {};

function tagOf(apiKey: string): string {
  const key = apiKey.trim();
  return `${key.length}:${key.slice(-4)}`;
}

function read(id: CloudProviderId): Cache | null {
  const kept = memory[id];
  if (kept) return kept;

  try {
    const raw = localStorage.getItem(PREFIX + id);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Cache;
    if (!parsed || !Array.isArray(parsed.models)) return null;
    memory[id] = parsed;
    return parsed;
  } catch {
    return null;
  }
}

/** The list for this key, or nothing if it was fetched with a different one. */
export function modelsFor(id: CloudProviderId, apiKey: string): ProviderModel[] {
  const cache = read(id);
  return cache && cache.tag === tagOf(apiKey) ? cache.models : [];
}

/** The provider's own name for a model id, when we have seen it. */
export function modelLabel(id: CloudProviderId, modelId: string): string | null {
  const found = read(id)?.models.find((model) => model.id === modelId);
  return found?.label ?? null;
}

export function forgetModels(id: CloudProviderId): void {
  delete memory[id];
  try {
    localStorage.removeItem(PREFIX + id);
  } catch {
    // Private mode, or storage full. The list just won't be remembered.
  }
}

export async function loadModels(id: CloudProviderId, apiKey: string): Promise<ProviderModel[]> {
  const models = await cloudProvider(id).listModels(apiKey);
  const cache: Cache = { tag: tagOf(apiKey), at: Date.now(), models };
  memory[id] = cache;

  try {
    localStorage.setItem(PREFIX + id, JSON.stringify(cache));
  } catch {
    // Not fatal: the list is in memory for this session either way.
  }

  return models;
}

export interface ModelListState {
  models: ProviderModel[];
  loading: boolean;
  error: string | null;
  /** True once the provider has answered for this key, even if the answer was "none". */
  loaded: boolean;
  refresh: () => void;
}

/**
 * Asks the provider for its list, once, when a key appears — then leaves it alone
 * until either the key changes or someone presses refresh.
 */
export function useModelList(id: CloudProviderId, apiKey: string): ModelListState {
  const key = apiKey.trim();
  const [models, setModels] = useState<ProviderModel[]>(() => modelsFor(id, key));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(() => modelsFor(id, key).length > 0);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!key) {
      setModels([]);
      setLoaded(false);
      setError(null);
      setLoading(false);
      return;
    }

    const cached = modelsFor(id, key);
    setModels(cached);
    setLoaded(cached.length > 0);
    setError(null);

    /* Something cached and nobody asking for a refresh: that is the whole job. */
    if (cached.length > 0 && attempt === 0) {
      setLoading(false);
      return;
    }

    let live = true;
    setLoading(true);

    loadModels(id, key)
      .then((list) => {
        if (!live) return;
        setModels(list);
        setLoaded(true);
      })
      .catch((failure) => {
        if (!live) return;
        setError(
          describeAiFailure(failure, `The model list could not be read from ${cloudProvider(id).label}.`),
        );
      })
      .finally(() => {
        if (live) setLoading(false);
      });

    return () => {
      live = false;
    };
  }, [id, key, attempt]);

  return { models, loading, error, loaded, refresh: () => setAttempt((count) => count + 1) };
}
