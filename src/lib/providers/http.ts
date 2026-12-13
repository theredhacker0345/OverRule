import { AiError } from "../errors";

/* ---------------------------------------------------------------------------
   One place where a request can fail at the network level.

   Google, OpenAI and Anthropic all nest their own sentence under
   `error.message`, so one extractor covers all three.
--------------------------------------------------------------------------- */

/** The provider's own sentence out of an error body, if it gave one. */
export function errorDetail(body: string): string {
  try {
    const parsed = JSON.parse(body) as { error?: { message?: string }; message?: string };
    return parsed?.error?.message ?? parsed?.message ?? "";
  } catch {
    return "";
  }
}

export function isAbort(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}

/**
 * Every call goes through here, so a dead network becomes a sentence instead of
 * "Failed to fetch". A blocked request — CORS, a proxy, an extension — lands in
 * exactly this catch, so the message names the likely cause instead of guessing.
 */
export async function callApi(service: string, url: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch (error) {
    if (isAbort(error)) throw error;
    throw new AiError(
      `Could not reach ${service} from this browser. Check your connection and try again — if the browser console mentions CORS, something between you and ${service} is blocking the request.`,
    );
  }
}

export async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}
