/* ---------------------------------------------------------------------------
   One error type for every model call — cloud or local. The UI needs a single
   message path, and a patient needs a sentence they can act on, not a stack
   trace or an HTTP status.
--------------------------------------------------------------------------- */

export class AiError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AiError";
  }
}

/** Turns anything thrown into something worth showing a human. */
export function describeAiFailure(error: unknown, fallback: string): string {
  if (error instanceof AiError) return error.message;
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}
