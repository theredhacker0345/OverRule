/* ---------------------------------------------------------------------------
   Schema plumbing — shared by every provider, cloud or local.

   Each step of the loop describes its answer exactly once, in a Gemini-dialect
   schema (UPPERCASE type names). From that one description we derive everything
   else:

     - `toJsonSchema` — the same shape as standard JSON Schema, for the providers
       that want one (OpenAI's strict mode, an Anthropic tool's input_schema);
     - `shape` — a filled-in blank of the right shape, which is what gets shown to
       a model that can only be given a prose prompt;
     - `repair` — a pass that fills any field a model left out or got the type
       wrong on, so the UI never maps over `undefined`.

   Nothing here talks to a network. It is all shape.
--------------------------------------------------------------------------- */

import { AiError } from "./errors";

const TYPE_MAP: Record<string, string> = {
  OBJECT: "object",
  STRING: "string",
  ARRAY: "array",
  INTEGER: "integer",
  NUMBER: "number",
  BOOLEAN: "boolean",
};

/** Gemini wants shouting types; JSON Schema (and WebLLM's grammar) wants the usual ones. */
export function toJsonSchema(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(toJsonSchema);
  if (!node || typeof node !== "object") return node;

  const src = node as Record<string, unknown>;
  const out: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(src)) {
    if (key === "type" && typeof value === "string") {
      out.type = TYPE_MAP[value] ?? value.toLowerCase();
      continue;
    }
    if (key === "properties" && value && typeof value === "object") {
      out.properties = Object.fromEntries(
        Object.entries(value as Record<string, unknown>).map(([name, child]) => [
          name,
          toJsonSchema(child),
        ]),
      );
      continue;
    }
    if (key === "items" || key === "additionalProperties") {
      out[key] = toJsonSchema(value);
      continue;
    }
    out[key] = value;
  }

  return out;
}

/**
 * A blank of the right shape. With `seed` it carries one example element for
 * arrays, which is what gets shown to the model as the answer's skeleton; without
 * it, empty containers are the right filler for repair.
 */
export function shape(node: unknown, seed: boolean): unknown {
  const src = node as Record<string, unknown> | undefined;

  switch (src?.type) {
    case "object": {
      const props = (src.properties ?? {}) as Record<string, unknown>;
      return Object.fromEntries(Object.entries(props).map(([key, child]) => [key, shape(child, seed)]));
    }
    case "array":
      return seed && src.items ? [shape(src.items, true)] : [];
    case "integer":
    case "number":
      return 0;
    case "boolean":
      return false;
    default:
      return "";
  }
}

/** Fills whatever a model left out, so the UI never maps over undefined. */
export function repair<T>(value: unknown, node: unknown): T {
  const src = node as Record<string, unknown> | undefined;

  if (src?.type === "object") {
    const props = (src.properties ?? {}) as Record<string, unknown>;
    const given =
      value && typeof value === "object" && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : {};

    const out: Record<string, unknown> = {};
    for (const [key, child] of Object.entries(props)) {
      const raw = given[key];
      out[key] = raw === undefined || raw === null ? shape(child, false) : repair(raw, child);
    }
    return out as T;
  }

  if (src?.type === "array") {
    const list = Array.isArray(value) ? value : [];
    return (src.items ? list.map((item) => repair(item, src.items)) : list) as T;
  }

  if (value === undefined || value === null) return shape(node, false) as T;

  if (src?.type === "integer" || src?.type === "number") {
    const num = typeof value === "number" ? value : Number(value);
    if (!Number.isFinite(num)) return 0 as T;
    return (src.type === "integer" ? Math.round(num) : num) as T;
  }

  if (src?.type === "boolean") return Boolean(value) as T;

  return String(value) as T;
}

/** Models wrap JSON in prose and code fences more often than they should. */
export function parseJsonObject(raw: string, what: string): unknown {
  const text = raw
    .trim()
    .replace(/^```(?:json)?/i, "")
    .replace(/```$/, "")
    .trim();

  try {
    return JSON.parse(text);
  } catch {
    // Fall through — the object may still be in there.
  }

  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start !== -1 && end > start) {
    try {
      return JSON.parse(text.slice(start, end + 1));
    } catch {
      // Fall through to the human message.
    }
  }

  throw new AiError(`The reply for ${what} wasn't usable JSON. Run that step again.`);
}
