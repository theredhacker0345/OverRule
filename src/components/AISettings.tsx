import { useCallback, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { providerName, type AiConfig } from "../lib/ai";
import { describeAiFailure } from "../lib/errors";
import {
  LOCAL_MODELS,
  baseModelId,
  f32Variant,
  findLocalModel,
  formatMb,
  formatTokens,
} from "../lib/models";
import {
  CLOUD_PROVIDERS,
  cloudProvider,
  type CloudProvider,
  type CloudProviderId,
} from "../lib/providers";
import { useModelList, type ModelListState } from "../lib/providerModels";
import {
  activeModelId,
  cacheState,
  ensureEngine,
  forgetModels,
  localSupport,
  type LocalProgress,
  type LocalSupport,
} from "../lib/webllm";

/* ---------------------------------------------------------------------------
   AI options — four places the thinking can happen.

   Three clouds, each with a key you supply yourself: Gemini, Claude and GPT.
   And one local model that runs in the page on your own GPU with no key at all.
   Which models a cloud offers is asked of that cloud at runtime, so a model that
   was retired last week never appears, and a model your account has gets found.

   The honest trade you are making here: a key typed into a page is a key anyone
   with devtools can read. That is fair with your own key on your own machine —
   it is not a way to host Overrule for other people.
--------------------------------------------------------------------------- */

function Icon({ path, className = "h-4 w-4" }: { path: string; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d={path} />
    </svg>
  );
}

const ICONS = {
  cloud: "M6 18h11a4.5 4.5 0 0 0 0-9 6.5 6.5 0 0 0-9.5 1.5A4.5 4.5 0 0 0 6 18z",
  layers: "M12 3l9 5-9 5-9-5 9-5zM3 13l9 5 9-5",
  spark: "M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z",
  chip: "M9 3v3M15 3v3M9 18v3M15 18v3M3 9h3M3 15h3M18 9h3M18 15h3M7 7h10v10H7z",
  download: "M12 4v10M8 10l4 4 4-4M5 20h14",
  check: "M20 6 9 17l-5-5",
  trash: "M4 7h16M9 7V5h6v2M7 7l1 13h8l1-13",
  alert: "M12 8v5m0 3h.01M10.3 3.9 2.7 17a2 2 0 0 0 1.7 3h15.2a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z",
  key: "M15 7a4 4 0 1 0-3.7 4L4 18.3V21h2.7l1.6-1.6M15 7h.01",
  refresh: "M21 12a9 9 0 1 1-2.6-6.4M21 4v5h-5",
  external: "M14 4h6v6M20 4l-8 8M18 14v6H4V6h6",
} as const;

const PROVIDER_ICONS: Record<CloudProviderId, string> = {
  google: ICONS.cloud,
  anthropic: ICONS.spark,
  openai: ICONS.layers,
};

function Chip({ tone, children }: { tone: "accent" | "ok" | "muted"; children: ReactNode }) {
  const tones = {
    accent: "bg-accent-soft text-accent",
    ok: "bg-ok/15 text-ok",
    muted: "bg-raised text-muted",
  } as const;

  return (
    <span
      className={`rounded-md px-1.5 py-0.5 text-[0.625rem] font-bold uppercase tracking-wide ${tones[tone]}`}
    >
      {children}
    </span>
  );
}

function ProgressRow({ progress }: { progress: LocalProgress }) {
  const pct = Math.round(Math.max(0, Math.min(1, progress.progress)) * 100);

  return (
    <div className="mt-2.5">
      <div className="flex items-baseline justify-between gap-3">
        <span className="truncate text-xs text-muted" title={progress.text}>
          {progress.text}
        </span>
        <span className="shrink-0 text-xs font-semibold tabular-nums text-ink">{pct}%</span>
      </div>
      <div
        className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-raised"
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Downloading and loading the local model"
      >
        <div
          className="h-full rounded-full bg-accent"
          style={{ width: `${pct}%`, transition: "width 120ms linear" }}
        />
      </div>
    </div>
  );
}

/* ------------------------------- model picker ------------------------------ */

interface ModelPickerProps {
  provider: CloudProvider;
  apiKey: string;
  value: string;
  onPick: (modelId: string) => void;
  list: ModelListState;
  disabled: boolean;
}

function ModelPicker({ provider, apiKey, value, onPick, list, disabled }: ModelPickerProps) {
  const hasKey = apiKey.trim().length > 0;
  const id = `${provider.id}-model`;

  /* A saved model the current list doesn't carry — a pinned build, or a list from
     an earlier key — stays selectable instead of silently vanishing. */
  const options =
    value && !list.models.some((model) => model.id === value)
      ? [{ id: value, label: value, note: "saved earlier" }, ...list.models]
      : list.models;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor={id} className="text-xs font-semibold">
          Model
        </label>
        <button
          type="button"
          className="btn btn-ghost !px-2.5 !py-1.5 !text-xs"
          onClick={list.refresh}
          disabled={disabled || !hasKey || list.loading}
          aria-busy={list.loading}
        >
          <Icon path={ICONS.refresh} className={`h-3.5 w-3.5 ${list.loading ? "spin" : ""}`} />
          {list.loading ? "Reading…" : list.models.length ? "Refresh list" : "Load models"}
        </button>
      </div>

      {!hasKey && (
        <p className="text-xs leading-relaxed text-muted">
          Paste your key above and Overrule reads the list of models that key can use, straight from{" "}
          {provider.label}. Nothing is requested until you do.
        </p>
      )}

      {hasKey && list.error && (
        <p
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-err/30 bg-err/10 p-3 text-xs leading-relaxed text-err"
        >
          <Icon path={ICONS.alert} className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{list.error}</span>
        </p>
      )}

      {hasKey && list.loading && !list.models.length && (
        <p className="text-xs leading-relaxed text-muted" aria-live="polite">
          Asking {provider.label} which models this key can use…
        </p>
      )}

      {hasKey && !list.loading && !list.error && list.loaded && !list.models.length && (
        <p className="text-xs leading-relaxed text-warn">
          That key came back with no usable chat models. Check the project's model access on{" "}
          {provider.label}, then load the list again.
        </p>
      )}

      {!!options.length && (
        <>
          <select
            id={id}
            className="field cursor-pointer !py-2 !text-sm"
            value={value}
            onChange={(event) => onPick(event.target.value)}
            disabled={disabled}
          >
            <option value="">Choose a model…</option>
            {options.map((model) => (
              <option key={model.id} value={model.id}>
                {model.label}
                {model.note ? ` — ${model.note}` : ""}
              </option>
            ))}
          </select>
          <p className="text-xs leading-relaxed text-muted">
            {list.models.length} model{list.models.length === 1 ? "" : "s"}, exactly as{" "}
            {provider.label} lists them for this key right now. Overrule ships no model list of its own,
            so the one you have access to is the one you see.
          </p>
        </>
      )}
    </div>
  );
}

/* --------------------------------- settings -------------------------------- */

interface AISettingsProps {
  config: AiConfig;
  onChange: (next: AiConfig) => void;
  disabled?: boolean;
}

export function AISettings({ config, onChange, disabled = false }: AISettingsProps) {
  const [support, setSupport] = useState<LocalSupport | null>(null);
  const [cachedBases, setCachedBases] = useState<string[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [progress, setProgress] = useState<LocalProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [justLoaded, setJustLoaded] = useState<string | null>(null);
  const [revealed, setRevealed] = useState<CloudProviderId | null>(null);
  const [usage, setUsage] = useState<string | null>(null);

  const cloudId = config.provider === "local" ? null : config.provider;
  const modelList = useModelList(cloudId ?? "google", cloudId ? config.keys[cloudId] : "");

  const patchKey = (id: CloudProviderId, value: string) =>
    onChange({ ...config, keys: { ...config.keys, [id]: value } });

  const patchModel = (id: CloudProviderId, value: string) =>
    onChange({ ...config, models: { ...config.models, [id]: value } });

  /* Once a cloud has answered, take the top of its list — so a key alone is enough
     to run. Nothing is assumed before the provider has actually spoken. */
  const settledModel = cloudId ? config.models[cloudId] : "";
  const topOfList = modelList.models[0]?.id ?? "";

  useEffect(() => {
    if (!cloudId || !modelList.loaded || !topOfList || settledModel) return;
    onChange({ ...config, models: { ...config.models, [cloudId]: topOfList } });
  }, [cloudId, modelList.loaded, topOfList, settledModel, config, onChange]);

  const refreshStorage = useCallback(async () => {
    try {
      const estimate = await navigator.storage?.estimate?.();
      if (estimate?.quota) {
        const usedMb = (estimate.usage ?? 0) / 1_000_000;
        const quotaGb = estimate.quota / 1_000_000_000;
        setUsage(
          `${usedMb < 1024 ? `${Math.round(usedMb)} MB` : `${(usedMb / 1024).toFixed(1)} GB`} used of ${quotaGb.toFixed(0)} GB available`,
        );
      }
    } catch {
      setUsage(null);
    }
  }, []);

  const refreshCache = useCallback(async () => {
    const states = await Promise.all(
      LOCAL_MODELS.map((model) => cacheState(model.id, f32Variant(model.id))),
    );
    setCachedBases(
      LOCAL_MODELS.filter((_, index) => states[index] === "cached").map((model) =>
        baseModelId(model.id),
      ),
    );
  }, []);

  useEffect(() => {
    let live = true;
    void (async () => {
      const result = await localSupport();
      if (!live) return;
      setSupport(result);
      if (result.webgpu) await refreshCache();
      await refreshStorage();
    })();
    return () => {
      live = false;
    };
  }, [refreshCache, refreshStorage]);

  useEffect(() => {
    if (!justLoaded) return;
    const timer = window.setTimeout(() => setJustLoaded(null), 6000);
    return () => window.clearTimeout(timer);
  }, [justLoaded]);

  const loaded = activeModelId();
  const busy = busyId !== null;

  async function download(modelId: string) {
    setError(null);
    setBusyId(modelId);
    setProgress({ progress: 0, text: "Fetching the model…" });

    try {
      await ensureEngine(modelId, setProgress);
      onChange({ ...config, provider: "local", localModelId: modelId });
      setJustLoaded(modelId);
      await refreshCache();
      await refreshStorage();
    } catch (err) {
      setError(
        describeAiFailure(err, "That model couldn't be loaded. Try another one, or use a cloud model."),
      );
    } finally {
      setBusyId(null);
      setProgress(null);
    }
  }

  async function useExisting(modelId: string) {
    onChange({ ...config, provider: "local", localModelId: modelId });
    setError(null);
    setBusyId(modelId);
    setProgress({ progress: 0, text: "Loading from your browser cache…" });
    try {
      await ensureEngine(modelId, setProgress);
      setJustLoaded(modelId);
    } catch (err) {
      setError(
        describeAiFailure(err, "That model couldn't be loaded. Try another one, or use a cloud model."),
      );
    } finally {
      setBusyId(null);
      setProgress(null);
    }
  }

  async function remove(modelId: string) {
    setError(null);
    setBusyId(modelId);
    try {
      await forgetModels([modelId, f32Variant(modelId)]);
      await refreshCache();
      await refreshStorage();
      setJustLoaded(null);
    } catch {
      setError(
        "The cached copy couldn't be removed. Your browser's site settings can clear it instead.",
      );
    } finally {
      setBusyId(null);
    }
  }

  const optionBase = "rounded-xl border p-3.5 transition-colors cursor-pointer";
  const optionOn = "border-accent/60 bg-accent-soft/40";
  const optionOff = "border-line bg-surface hover:border-accent/30";

  const isReady = (id: CloudProviderId) =>
    Boolean(config.keys[id].trim() && config.models[id].trim());

  return (
    <div className="space-y-6">
      {/* ------------------------------ provider ------------------------------ */}
      <fieldset className="space-y-2.5" disabled={disabled}>
        <legend className="text-[0.6875rem] font-semibold uppercase tracking-wider text-muted">
          Where the thinking happens
        </legend>

        <div className="grid gap-2.5 sm:grid-cols-2">
          {CLOUD_PROVIDERS.map((provider) => (
            <label
              key={provider.id}
              className={`${optionBase} ${config.provider === provider.id ? optionOn : optionOff}`}
            >
              <span className="flex flex-wrap items-center gap-2.5">
                <input
                  type="radio"
                  name="ai-provider"
                  className="h-4 w-4 accent-accent"
                  checked={config.provider === provider.id}
                  onChange={() => onChange({ ...config, provider: provider.id })}
                />
                <Icon path={PROVIDER_ICONS[provider.id]} className="h-4 w-4 text-muted" />
                <span className="text-sm font-semibold">{provider.label}</span>
                {isReady(provider.id) && <Chip tone="ok">Ready</Chip>}
              </span>
              <span className="mt-1.5 block pl-[1.6rem] text-xs leading-relaxed text-muted">
                {provider.blurb}
              </span>
            </label>
          ))}

          <label className={`${optionBase} ${config.provider === "local" ? optionOn : optionOff}`}>
            <span className="flex items-center gap-2.5">
              <input
                type="radio"
                name="ai-provider"
                className="h-4 w-4 accent-accent"
                checked={config.provider === "local"}
                onChange={() => onChange({ ...config, provider: "local" })}
              />
              <Icon path={ICONS.chip} className="h-4 w-4 text-muted" />
              <span className="text-sm font-semibold">Local model</span>
            </span>
            <span className="mt-1.5 block pl-[1.6rem] text-xs leading-relaxed text-muted">
              Runs on your own GPU through WebGPU. No key, no account, nothing uploaded — and it keeps
              working with the network off.
            </span>
          </label>
        </div>
      </fieldset>

      {/* -------------------------------- cloud -------------------------------- */}
      {cloudId && (
        <div className="space-y-4 rounded-xl border border-line bg-raised/50 p-3.5">
          <div className="space-y-2">
            <label
              htmlFor={`${cloudId}-key`}
              className="flex items-center gap-1.5 text-xs font-semibold"
            >
              <Icon path={ICONS.key} className="h-3.5 w-3.5 text-muted" />
              {cloudProvider(cloudId).keyLabel}
            </label>
            <div className="flex gap-2">
              <input
                id={`${cloudId}-key`}
                className="field !py-2 !text-sm"
                type={revealed === cloudId ? "text" : "password"}
                placeholder={cloudProvider(cloudId).keyPlaceholder}
                autoComplete="off"
                spellCheck={false}
                value={config.keys[cloudId]}
                onChange={(event) => patchKey(cloudId, event.target.value)}
                disabled={disabled}
              />
              <button
                type="button"
                className="btn btn-ghost !px-3"
                onClick={() => setRevealed(revealed === cloudId ? null : cloudId)}
                aria-pressed={revealed === cloudId}
                disabled={disabled}
              >
                {revealed === cloudId ? "Hide" : "Show"}
              </button>
            </div>
            <p className="text-xs leading-relaxed text-muted">{cloudProvider(cloudId).keyHelp}</p>
            <a
              href={cloudProvider(cloudId).keyUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent underline underline-offset-2"
            >
              {cloudProvider(cloudId).keyUrlLabel}
              <Icon path={ICONS.external} className="h-3 w-3" />
            </a>
          </div>

          <ModelPicker
            provider={cloudProvider(cloudId)}
            apiKey={config.keys[cloudId]}
            value={config.models[cloudId]}
            onPick={(modelId) => patchModel(cloudId, modelId)}
            list={modelList}
            disabled={disabled}
          />

          <p className="flex items-start gap-2 border-t border-line pt-3 text-xs leading-relaxed text-muted">
            <Icon path={ICONS.alert} className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warn" />
            <span>
              A key typed into a page is a key anyone with devtools can read, and cloud calls are billed
              to you. That is a fair trade with your own key on your own machine. It is not a way to host
              Overrule for other people — that needs the call moved behind a server function.
            </span>
          </p>
        </div>
      )}

      {/* -------------------------------- local -------------------------------- */}
      {config.provider === "local" && (
        <div className="space-y-3.5">
          <div className="flex items-start gap-2.5 rounded-xl border border-line bg-raised p-3">
            <Icon
              path={support && !support.webgpu ? ICONS.alert : ICONS.check}
              className={`mt-0.5 h-4 w-4 shrink-0 ${support && !support.webgpu ? "text-err" : "text-ok"}`}
            />
            <div className="min-w-0 text-xs leading-relaxed">
              {!support && <p className="text-muted">Checking what this machine can run…</p>}
              {support && !support.webgpu && <p className="text-ink">{support.reason}</p>}
              {support && support.webgpu && (
                <>
                  <p className="font-semibold text-ink">
                    WebGPU is available{support.adapterLabel ? ` · ${support.adapterLabel}` : ""}
                  </p>
                  <p className="mt-0.5 text-muted">
                    {support.shaderF16
                      ? "Your GPU supports half-precision shaders, so the smaller build is used."
                      : "Your GPU has no half-precision shaders, so Overrule downloads the wider q4f32 build of the same weights — a little larger and slower, but it will run."}
                  </p>
                </>
              )}
            </div>
          </div>

          {support?.webgpu && (
            <fieldset className="space-y-2.5" disabled={disabled || busy}>
              <legend className="text-[0.6875rem] font-semibold uppercase tracking-wider text-muted">
                The model — one click to download, kept for next time
              </legend>

              {LOCAL_MODELS.map((model) => {
                const base = baseModelId(model.id);
                const isSelected = baseModelId(config.localModelId) === base;
                const isCached = cachedBases.includes(base);
                const isLoaded = Boolean(loaded) && baseModelId(loaded as string) === base;
                const isBusy = busyId === model.id;

                return (
                  <div
                    key={model.id}
                    className={`rounded-xl border p-3.5 transition-colors ${
                      isSelected ? "border-accent/60 bg-accent-soft/30" : "border-line bg-surface"
                    }`}
                  >
                    <div className="flex flex-wrap items-start gap-3">
                      <input
                        type="radio"
                        id={`model-${base}`}
                        name="local-model"
                        className="mt-1 h-4 w-4 shrink-0 accent-accent"
                        checked={isSelected}
                        onChange={() =>
                          onChange({ ...config, provider: "local", localModelId: model.id })
                        }
                      />

                      <div className="min-w-0 flex-1 sm:min-w-[12rem]">
                        <label
                          htmlFor={`model-${base}`}
                          className="flex cursor-pointer flex-wrap items-center gap-1.5 text-sm font-semibold text-ink"
                        >
                          {model.label}
                          {model.recommended && <Chip tone="accent">Recommended</Chip>}
                          {isLoaded && <Chip tone="ok">Loaded</Chip>}
                          {isCached && !isLoaded && <Chip tone="muted">In this browser</Chip>}
                        </label>
                        <p className="mt-1 text-xs tabular-nums text-muted">
                          {model.params} params · ~{formatMb(model.downloadMb)} download ·{" "}
                          {formatTokens(model.contextTokens)} context
                        </p>
                        <p className="mt-1.5 text-xs leading-relaxed text-ink">{model.fit}</p>
                        <p className="mt-1 text-xs leading-relaxed text-muted">{model.caveat}</p>
                      </div>

                      <div className="flex w-full shrink-0 flex-wrap items-center gap-2 sm:w-auto">
                        {!isCached && !isLoaded && (
                          <button
                            type="button"
                            className="btn btn-ghost !px-2.5 !py-1.5 !text-xs"
                            onClick={() => void download(model.id)}
                            disabled={disabled || busy}
                          >
                            <Icon path={ICONS.download} className="h-3.5 w-3.5" />
                            {isBusy ? "Downloading…" : "Download & use"}
                          </button>
                        )}
                        {isCached && !isLoaded && (
                          <button
                            type="button"
                            className="btn btn-ghost !px-2.5 !py-1.5 !text-xs"
                            onClick={() => void useExisting(model.id)}
                            disabled={disabled || busy}
                          >
                            <Icon path={ICONS.spark} className="h-3.5 w-3.5" />
                            {isBusy ? "Loading…" : "Load"}
                          </button>
                        )}
                        {(isCached || isLoaded) && (
                          <button
                            type="button"
                            className="btn btn-ghost !px-2.5 !py-1.5 !text-xs"
                            onClick={() => void remove(model.id)}
                            disabled={disabled || (busy && !isBusy)}
                            title="Delete the cached weights from this browser"
                          >
                            <Icon path={ICONS.trash} className="h-3.5 w-3.5" />
                            Remove
                          </button>
                        )}
                      </div>
                    </div>

                    {isBusy && progress && <ProgressRow progress={progress} />}
                  </div>
                );
              })}
            </fieldset>
          )}

          {justLoaded && (
            <p className="flex items-start gap-2 rounded-xl border border-ok/40 bg-ok/10 p-3 text-sm leading-relaxed text-ok">
              <Icon path={ICONS.check} className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                <strong className="font-semibold">
                  {findLocalModel(justLoaded)?.label ?? "That model"} is loaded and ready.
                </strong>{" "}
                It runs on your GPU, needs no key, and keeps working with the network off. Press Build
                appeal whenever you like.
              </span>
            </p>
          )}

          {error && (
            <p
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-err/30 bg-err/10 p-3 text-sm leading-relaxed text-err"
            >
              <Icon path={ICONS.alert} className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                {error} You can also switch back to{" "}
                <button
                  type="button"
                  className="underline underline-offset-2"
                  onClick={() => onChange({ ...config, provider: "google" })}
                >
                  a cloud model
                </button>
                .
              </span>
            </p>
          )}

          {usage && (
            <p className="text-xs leading-relaxed text-muted">
              Browser storage on this origin: <span className="tabular-nums">{usage}</span>. WebLLM
              caches the weights there, so a second run skips the download.
            </p>
          )}
        </div>
      )}

      <p className="border-t border-line pt-3 text-xs leading-relaxed text-muted">
        Currently set to <strong className="text-ink">{providerName(config)}</strong>.
      </p>
    </div>
  );
}
