import { AiError } from "../errors";
import { callApi, errorDetail, readJson } from "./http";
import type { CloudProvider, GenerateRequest, ProviderModel } from "./types";

/* ---------------------------------------------------------------------------
   Google Gemini, called straight from the page.

   Which models exist is asked for, never assumed: `GET /v1beta/models` returns
   the catalogue this key can use, and Overrule orders it by what the ids say —
   newest version, then the stronger tier, and stable builds ahead of previews.
   Nothing anywhere in the app names a model.

   `generateContent` takes a responseSchema, so the reply is shape-guaranteed
   before it ever reaches us.
--------------------------------------------------------------------------- */

const BASE = "https://generativelanguage.googleapis.com/v1beta";

const UNSTABLE = /preview|experimental|(^|-)exp|thinking/;

const TIERS: [RegExp, number][] = [
  [/ultra/, 5],
  [/pro/, 4],
  [/flash-lite|lite/, 2],
  [/flash/, 3],
  [/nano/, 1],
];

function version(id: string): number {
  const match = id.match(/(\d+)(?:\.(\d+))?/);
  return match ? Number(match[1]) + Number(match[2] ?? "0") / 10 : 0;
}

function tier(id: string): number {
  for (const [pattern, rank] of TIERS) if (pattern.test(id)) return rank;
  return 0;
}

function order(a: ProviderModel, b: ProviderModel): number {
  return (
    Number(UNSTABLE.test(a.id)) - Number(UNSTABLE.test(b.id)) ||
    version(b.id) - version(a.id) ||
    tier(b.id) - tier(a.id) ||
    a.id.localeCompare(b.id)
  );
}

function human(status: number, body: string, model?: string): string {
  const detail = errorDetail(body);

  if (status === 400 && /API key not valid|API_KEY_INVALID/i.test(detail)) {
    return "That Gemini API key was rejected. Copy it again from Google AI Studio and paste the whole thing.";
  }
  if (status === 401 || status === 403) {
    return "This key cannot use the Gemini API. Check it is enabled for the Generative Language API in Google AI Studio, and that billing is set up if the free tier is spent.";
  }
  if (status === 404) {
    return model
      ? `That key cannot see the model “${model}”. Load the model list again and pick one that is still offered.`
      : "The Gemini API could not be reached with this key. Check it belongs to a project with the Generative Language API turned on.";
  }
  if (status === 413) {
    return "The denial notice plus the instructions were longer than this model will take. Try a shorter paste, or a model with a larger context window.";
  }
  if (status === 429) {
    return "This key has hit its rate limit or spent its free-tier quota. Wait a minute, or check the project's quota in Google AI Studio.";
  }
  if (status >= 500) return "Gemini is having trouble right now. Try again in a moment.";
  return detail || `Gemini returned an error (${status}). Try again?`;
}

async function listModels(apiKey: string): Promise<ProviderModel[]> {
  const response = await callApi(SERVICE, `${BASE}/models?pageSize=200`, {
    headers: { "x-goog-api-key": apiKey },
  });

  if (!response.ok) throw new AiError(human(response.status, await response.text()));

  const data = (await readJson(response)) as { models?: Record<string, unknown>[] } | null;
  const rows = Array.isArray(data?.models) ? data.models : [];

  return rows
    .filter((row) => {
      const methods = row.supportedGenerationMethods;
      return Array.isArray(methods) && (methods as string[]).includes("generateContent");
    })
    .map((row) => {
      const id = String(row.name ?? "").replace(/^models\//, "");
      const limit = Number(row.inputTokenLimit ?? 0);
      return {
        id,
        label: String(row.displayName ?? id) || id,
        note: limit > 0 ? `${Math.round(limit / 1000)}k context` : undefined,
      };
    })
    .filter((model) => model.id.length > 0)
    .sort(order);
}

async function generate({
  apiKey,
  model,
  system,
  prompt,
  schema,
}: GenerateRequest): Promise<unknown> {
  const response = await callApi(
    SERVICE,
    `${BASE}/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        /* Temperature is left at the model's own default on purpose: some of the
           newer builds reject a value here, and the schema already pins the shape. */
        generationConfig: { responseMimeType: "application/json", responseSchema: schema },
      }),
    },
  );

  if (!response.ok) throw new AiError(human(response.status, await response.text(), model));

  const data = (await readJson(response)) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
    promptFeedback?: { blockReason?: string };
  } | null;

  const raw =
    data?.candidates?.[0]?.content?.parts?.map((part) => part?.text ?? "").join("") ?? "";

  if (!raw) {
    const blocked = data?.promptFeedback?.blockReason;
    throw new AiError(
      blocked
        ? "The request was blocked by Gemini's safety filters. Try rewording the denial notice."
        : `${model} returned an empty response. Run that step again.`,
    );
  }

  try {
    return JSON.parse(raw);
  } catch {
    throw new AiError(`${model} replied with JSON that would not parse. Run that step again.`);
  }
}

const SERVICE = "the Google Gemini API";

export const google: CloudProvider = {
  id: "google",
  label: "Google Gemini",
  short: "Gemini",
  service: "the Google Gemini API",
  blurb:
    "Gemini on Google's servers. Long context, and it returns shape-guaranteed JSON. Free tier available.",
  keyLabel: "Google AI Studio API key",
  keyPlaceholder: "AIza…",
  keyHelp:
    "Kept in this browser's local storage only, and sent to Google with each request and nowhere else. Free-tier keys are rate limited.",
  keyUrl: "https://aistudio.google.com/apikey",
  keyUrlLabel: "Get a Gemini key",
  listModels,
  generate,
};
