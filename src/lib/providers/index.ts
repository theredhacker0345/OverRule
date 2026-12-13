import { anthropic } from "./anthropic";
import { google } from "./google";
import { openai } from "./openai";
import type { CloudProvider, CloudProviderId } from "./types";

/* ---------------------------------------------------------------------------
   The registry. Adding a cloud means adding one file that satisfies
   `CloudProvider` and listing it here — the picker, the model list, the settings
   and the dispatcher all read from this.
--------------------------------------------------------------------------- */

const BY_ID: Record<CloudProviderId, CloudProvider> = { google, openai, anthropic };

/** Picker order. */
export const CLOUD_PROVIDERS: CloudProvider[] = [google, anthropic, openai];

export function cloudProvider(id: CloudProviderId): CloudProvider {
  return BY_ID[id];
}

export { CLOUD_PROVIDER_IDS, isCloudProviderId } from "./types";
export type {
  CloudProvider,
  CloudProviderId,
  GenerateRequest,
  ProviderId,
  ProviderModel,
} from "./types";
