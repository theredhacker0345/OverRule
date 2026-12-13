import { AiError } from "../errors";
import { parseJsonObject } from "../schema";
import { callApi, errorDetail, readJson } from "./http";
import type { CloudProvider, GenerateRequest, ProviderModel } from "./types";

/* ---------------------------------------------------------------------------
   OpenAI, called straight from the page with your own key.

   `GET /v1/models` is the catalogue — it mixes in embeddings, voices and image
   models, so the chat-capable families are kept and the rest dropped. Ordering is
   newest first, because that is the only ordering signal the API gives us.

   The call itself asks for `response_format: json_schema` in strict mode, whose
   requirements (every object closed, every key required) are derived from the
   step's schema. Not every model OpenAI serves speaks that dialect, and the
   reasoning models refuse a `system` message, so a single retry in the
   widest-supported dialect covers both rather than us guessing which model was
   picked.
--------------------------------------------------------------------------- */

const BASE = "https://api.openai.com/v1";
const SERVICE = "the OpenAI API";

const CHAT_FAMILY = /^(gpt-|o\d|chatgpt-|ft:)/i;
const NOT_CHAT =
  /embedding|moderation|whisper|tts|dall-e|realtime|transcri|audio|image|sora|instruct|search|deep-research|computer-use/i;

/** Priority for the default pick: anything specialised sorts below the general models. */
function weight(model: ProviderModel): number {
  return /pro|deep-research|preview|mini|nano/i.test(model.id) ? 1 : 0;
}

function order(a: ProviderModel, b: ProviderModel): number {
  return (
    weight(a) - weight(b) ||
    (b.createdAt ?? 0) - (a.createdAt ?? 0) ||
    a.id.localeCompare(b.id)
  );
}

function human(status: number, body: string, model?: string): string {
  const detail = errorDetail(body);

  if (status === 401) {
    return "That OpenAI key was rejected. Copy it again from platform.openai.com and paste the whole thing.";
  }
  if (status === 403) {
    return model
      ? `This key is not allowed to use “${model}”. Check the project's model access on your OpenAI account, then pick another model from the list.`
      : "This key is not allowed to do that. Check the project and organisation settings on your OpenAI account.";
  }
  if (status === 404) {
    return model
      ? `“${model}” is not available to this key. Load the model list again and pick one your project can use.`
      : "The OpenAI API returned 404 — the key's project may not have API access, or billing is not set up on the account.";
  }
  if (status === 429) {
    return /insufficient_quota|check your plan and billing|exceeded your current quota/i.test(detail)
      ? "This OpenAI account is out of credit. Add billing credit, or switch to another provider in AI options."
      : "This key has hit OpenAI's rate limit. Wait a minute and run that step again.";
  }
  if (status === 400 && /context_length|maximum context|too long/i.test(detail)) {
    return "The denial notice plus the instructions were longer than this model's context window. Pick a model with a larger context, or paste less into the box.";
  }
  if (status >= 500) return "OpenAI is having trouble right now. Try again in a moment.";
  return detail || `OpenAI returned an error (${status}). Try again?`;
}

async function listModels(apiKey: string): Promise<ProviderModel[]> {
  const response = await callApi(SERVICE, `${BASE}/models`, {
    headers: { Authorization: `Bearer ${apiKey}` },
  });

  if (!response.ok) throw new AiError(human(response.status, await response.text()));

  const data = (await readJson(response)) as { data?: Record<string, unknown>[] } | null;
  const rows = Array.isArray(data?.data) ? data.data : [];

  return rows
    .filter((row) => typeof row.id === "string" && CHAT_FAMILY.test(row.id) && !NOT_CHAT.test(row.id))
    .map((row) => {
      const id = String(row.id);
      const created = Number(row.created ?? 0);
      return {
        id,
        label: id,
        note: row.shutdown_date ? `retires ${String(row.shutdown_date)}` : undefined,
        createdAt: created > 0 ? created : undefined,
      };
    })
    .sort(order);
}

/** Strict mode wants every object closed and every key required. */
function strictSchema(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(strictSchema);
  if (!node || typeof node !== "object") return node;

  const source = node as Record<string, unknown>;
  const out: Record<string, unknown> = { ...source };

  if (out.properties && typeof out.properties === "object") {
    const properties = out.properties as Record<string, unknown>;
    out.properties = Object.fromEntries(
      Object.entries(properties).map(([key, value]) => [key, strictSchema(value)]),
    );
    out.required = Object.keys(properties);
    out.additionalProperties = false;
  }

  if (out.items) out.items = strictSchema(out.items);

  return out;
}

function toValue(data: unknown, model: string, what: string): unknown {
  const choice = (
    data as {
      choices?: { message?: { content?: string; refusal?: string }; finish_reason?: string }[];
    } | null
  )?.choices?.[0];

  const content = choice?.message?.content ?? "";

  if (!content) {
    if (choice?.message?.refusal) {
      throw new AiError(`${model} declined this step: ${choice.message.refusal}`);
    }
    if (choice?.finish_reason === "length") {
      throw new AiError(
        `${model} ran out of room before it finished. Run that step again, or pick a model with a larger output limit.`,
      );
    }
    throw new AiError(`${model} returned an empty response. Run that step again.`);
  }

  try {
    return JSON.parse(content);
  } catch {
    return parseJsonObject(content, what);
  }
}

async function send(apiKey: string, body: unknown): Promise<Response> {
  return callApi(SERVICE, `${BASE}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify(body),
  });
}

async function generate({
  apiKey,
  model,
  system,
  prompt,
  jsonSchema,
  skeleton,
  what,
}: GenerateRequest): Promise<unknown> {
  const strict = await send(apiKey, {
    model,
    messages: [
      { role: "system", content: system },
      { role: "user", content: prompt },
    ],
    response_format: {
      type: "json_schema",
      json_schema: { name: "overrule_result", strict: true, schema: strictSchema(jsonSchema) },
    },
  });

  if (strict.ok) return toValue(await readJson(strict), model, what);

  const failure = await strict.text();

  if (strict.status === 400 || strict.status === 404) {
    const fallback = await send(apiKey, {
      model,
      messages: [
        {
          role: "user",
          content: `${system}

${prompt}

Reply with one JSON object and nothing else — no prose, no code fences. It must match this shape exactly, keeping the same keys:
${JSON.stringify(skeleton, null, 2)}`,
        },
      ],
      response_format: { type: "json_object" },
    });

    if (fallback.ok) return toValue(await readJson(fallback), model, what);
    throw new AiError(human(fallback.status, await fallback.text(), model));
  }

  throw new AiError(human(strict.status, failure, model));
}

export const openai: CloudProvider = {
  id: "openai",
  label: "OpenAI",
  short: "OpenAI",
  service: "the OpenAI API",
  blurb:
    "GPT models on OpenAI's servers. The largest catalogue of the three, and every call is billed to your account.",
  keyLabel: "OpenAI API key",
  keyPlaceholder: "sk-…",
  keyHelp:
    "Kept in this browser only, and sent straight to OpenAI with each request. These calls are billed to your account, so use a dedicated key and set a spend limit on it.",
  keyUrl: "https://platform.openai.com/api-keys",
  keyUrlLabel: "Get an OpenAI key",
  listModels,
  generate,
};
