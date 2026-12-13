import { AiError } from "../errors";
import { parseJsonObject } from "../schema";
import { callApi, errorDetail, readJson } from "./http";
import type { CloudProvider, GenerateRequest, ProviderModel } from "./types";

/* ---------------------------------------------------------------------------
   Anthropic (Claude), called straight from the page with your own key.

   Two things are specific to this one:

   1. Anthropic refuses browser-originated calls unless the request opts in with
      `anthropic-dangerous-direct-browser-access: true`. Their own name for that
      header is the warning: a key that lives in a page is a key anyone with
      devtools can read. It is fine with your own key on your own machine, which
      is exactly what this mode is for.

   2. There is no `response_format`. The structured-output route is a tool the
      model is obliged to call, whose `input_schema` is the step's schema — so the
      reply arrives already parsed, in `input`, with no prose to strip.
--------------------------------------------------------------------------- */

const BASE = "https://api.anthropic.com/v1";
const SERVICE = "the Anthropic API";
const API_VERSION = "2023-06-01";
const TOOL = "overrule_result";

function headers(apiKey: string): Record<string, string> {
  return {
    "content-type": "application/json",
    "x-api-key": apiKey,
    "anthropic-version": API_VERSION,
    "anthropic-dangerous-direct-browser-access": "true",
  };
}

function human(status: number, body: string, model?: string): string {
  const detail = errorDetail(body);

  if (status === 401) {
    return "That Anthropic key was rejected. Copy it again from console.anthropic.com and paste the whole thing.";
  }
  if (status === 403) {
    return model
      ? `This key is not allowed to use “${model}”. Check the workspace settings on your Anthropic account, then pick another model from the list.`
      : "This key is not allowed to do that. Check the workspace settings on your Anthropic account.";
  }
  if (status === 404) {
    return model
      ? `“${model}” is not available to this key. Load the model list again and pick one it can use.`
      : "The Anthropic API could not be reached with this key.";
  }
  if (status === 413) {
    return "The denial notice plus the instructions were longer than this model will take. Try a shorter paste, or a model with a larger context window.";
  }
  if (status === 429 || /credit balance/i.test(detail)) {
    return /credit balance|insufficient/i.test(detail)
      ? "This Anthropic account is out of credit. Add credit, or switch to another provider in AI options."
      : "This key has hit Anthropic's rate limit. Wait a minute and run that step again.";
  }
  if (status === 529) return "Anthropic is overloaded right now. Try again in a moment.";
  if (status >= 500) return "Anthropic is having trouble right now. Try again in a moment.";
  return detail || `Anthropic returned an error (${status}). Try again?`;
}

async function listModels(apiKey: string): Promise<ProviderModel[]> {
  const response = await callApi(SERVICE, `${BASE}/models?limit=100`, { headers: headers(apiKey) });

  if (!response.ok) throw new AiError(human(response.status, await response.text()));

  const data = (await readJson(response)) as { data?: Record<string, unknown>[] } | null;
  const rows = Array.isArray(data?.data) ? data.data : [];

  return rows
    .filter((row) => typeof row.id === "string" && row.id.length > 0)
    .map((row) => {
      const id = String(row.id);
      const created = Date.parse(String(row.created_at ?? ""));
      return {
        id,
        label: String(row.display_name ?? id) || id,
        createdAt: Number.isFinite(created) ? Math.floor(created / 1000) : undefined,
      };
    })
    .sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0) || a.id.localeCompare(b.id));
}

async function generate({
  apiKey,
  model,
  system,
  prompt,
  jsonSchema,
  maxTokens,
  what,
}: GenerateRequest): Promise<unknown> {
  const response = await callApi(SERVICE, `${BASE}/messages`, {
    method: "POST",
    headers: headers(apiKey),
    body: JSON.stringify({
      model,
      /* Anthropic requires an explicit ceiling. The schema, not the ceiling, is
         what shapes the reply. */
      max_tokens: Math.min(Math.max(maxTokens ?? 4096, 1024), 8192),
      system,
      messages: [{ role: "user", content: prompt }],
      tools: [
        {
          name: TOOL,
          description: "Return the finished result for this step.",
          input_schema: jsonSchema,
        },
      ],
      tool_choice: { type: "tool", name: TOOL },
    }),
  });

  if (!response.ok) throw new AiError(human(response.status, await response.text(), model));

  const data = (await readJson(response)) as {
    content?: { type?: string; text?: string; input?: unknown }[];
    stop_reason?: string;
  } | null;

  const blocks = Array.isArray(data?.content) ? data.content : [];

  const called = blocks.find((block) => block.type === "tool_use" && block.input !== undefined);
  if (called) return called.input;

  const text = blocks
    .filter((block) => block.type === "text")
    .map((block) => block.text ?? "")
    .join("")
    .trim();
  if (text) return parseJsonObject(text, what);

  if (data?.stop_reason === "max_tokens") {
    throw new AiError(
      `${model} ran out of room before it finished. Run that step again, or pick a model with a larger output limit.`,
    );
  }
  throw new AiError(`${model} returned an empty response. Run that step again.`);
}

export const anthropic: CloudProvider = {
  id: "anthropic",
  label: "Anthropic (Claude)",
  short: "Claude",
  service: "the Anthropic API",
  blurb:
    "Claude on Anthropic's servers. Strong on long, careful letters — and billed to your account per call.",
  keyLabel: "Anthropic API key",
  keyPlaceholder: "sk-ant-…",
  keyHelp:
    "Kept in this browser only, and sent straight to Anthropic with each request. Calls are billed to your account. Anthropic requires an explicit opt-in for browser calls, which Overrule sends for you.",
  keyUrl: "https://console.anthropic.com/settings/keys",
  keyUrlLabel: "Get a Claude key",
  listModels,
  generate,
};
