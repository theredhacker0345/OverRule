import { AISettings } from "./AISettings";
import type { AiConfig } from "../lib/ai";
import { LOCAL_MODELS, formatMb, formatTokens } from "../lib/models";

/* ---------------------------------------------------------------------------
   AI options — the full picture: what Overrule can think with, what we looked
   at and passed over, and the honest limits of running a model on your own
   machine. The same settings panel as the app, so a model can be downloaded
   from right here in one click.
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
  check: "M20 6 9 17l-5-5",
  cross: "M18 6 6 18M6 6l12 12",
  arrow: "M5 12h14M13 6l6 6-6 6",
} as const;

interface Compared {
  name: string;
  chosen: boolean;
  where: string;
  needs: string;
  verdict: string;
}

const RESEARCH: Compared[] = [
  {
    name: "Google Gemini",
    chosen: true,
    where: "Google's servers, called straight from the browser",
    needs: "Your own API key, stored in this browser",
    verdict:
      "The default cloud pick: structured output with a schema, a long context that swallows a full denial notice, and a free tier. OpenAI and Anthropic are wired up alongside it — all three cloud providers use the same bring-your-own-key model.",
  },
  {
    name: "MLC WebLLM (local)",
    chosen: true,
    where: "Your GPU, inside the page, via WebGPU",
    needs: "A WebGPU browser — no key, no account, no upload",
    verdict:
      "Chosen for local. It ships its own prebuilt model list with exact download sizes, reports load progress, caches weights so the second run is instant, and accepts a JSON Schema as a decoding grammar — which is what makes a half-billion-parameter model usable for shaped output.",
  },
  {
    name: "Transformers.js / ONNX Runtime Web",
    chosen: false,
    where: "Your GPU or CPU, in the page",
    needs: "A WebGPU browser",
    verdict:
      "Passed over. It runs browser-size models well, but you assemble the chat template, the quantisation and the sampling yourself, and the small ONNX models we tried were weaker at holding a written brief than the WebLLM builds of the same size.",
  },
  {
    name: "Ollama or LM Studio",
    chosen: false,
    where: "A desktop app on your machine",
    needs: "An install, a running local server, and a CORS exception",
    verdict:
      "Passed over for this build. Excellent model choice and speed, but it cannot be a one-click download in a browser tab — it is a desktop install, and Overrule is deliberately a page you open.",
  },
  {
    name: "Chrome's built-in Prompt API",
    chosen: false,
    where: "A Gemini Nano model shipped inside Chrome",
    needs: "Chrome only, plus an origin trial or flag",
    verdict:
      "Passed over for now. Attractive — nothing to download — but it is Chrome-only, gated, and gives no control over the model, so it cannot be the option we promise everyone.",
  },
  {
    name: "OpenAI and Anthropic (Claude)",
    chosen: true,
    where: "Their servers, called straight from the browser",
    needs: "Your own API key per provider, stored in this browser",
    verdict:
      "Supported with bring-your-own-key, just like Gemini. Pick either one in the settings, paste its key and choose a model from that provider's own live list. The key authorises billable calls, so treat it like a password and use local models if you would rather not share one with this page.",
  },
];

export function AIPage({
  config,
  onChange,
}: {
  config: AiConfig;
  onChange: (next: AiConfig) => void;
}) {
  return (
    <main id="main-content" className="mx-auto max-w-4xl px-5 pb-20 pt-12">
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
        AI options
      </p>
      <h1 className="mt-3 text-balance font-serif text-4xl leading-[1.1] tracking-tight sm:text-[2.75rem]">
        Two brains, and you pick which one reads your denial.
      </h1>
      <p className="mt-4 max-w-2xl text-[0.9375rem] leading-relaxed text-muted">
        Overrule can think in the cloud with a provider you choose — Gemini, OpenAI or Anthropic, on
        a key you supply — or entirely on your own machine with a small model downloaded into this
        browser. The choice does not change the five steps, only the sharpness of the drafts and where
        your letter physically goes.
      </p>

      <div className="mt-8 flex flex-wrap gap-2">
        <a href="#/" className="btn btn-primary">
          <Icon path={ICONS.arrow} className="h-4 w-4 rotate-180" />
          Back to the app
        </a>
        <a href="#ai-settings" className="btn btn-ghost">
          Jump to the model list
        </a>
      </div>

      {/* ------------------------------- comparison ------------------------------ */}
      <section className="mt-12" aria-labelledby="compare-heading">
        <h2 id="compare-heading" className="text-sm font-semibold">
          Side by side
        </h2>
        <div
          className="mt-4 overflow-x-auto rounded-lg"
          role="region"
          aria-label="Cloud and local provider comparison, scrollable"
          tabIndex={0}
        >
          <table className="w-full min-w-[52rem] border-collapse text-sm">
            <caption className="sr-only">
              Comparison of the three cloud providers and the local model for running Overrule
            </caption>
            <thead>
              <tr className="border-b border-line text-left">
                <th scope="col" className="py-2 pr-4 text-xs font-semibold uppercase tracking-wider text-muted">
                  &nbsp;
                </th>
                <th scope="col" className="py-2 pr-4 text-xs font-semibold uppercase tracking-wider text-muted">
                  Gemini (cloud)
                </th>
                <th scope="col" className="py-2 pr-4 text-xs font-semibold uppercase tracking-wider text-muted">
                  OpenAI (cloud)
                </th>
                <th scope="col" className="py-2 pr-4 text-xs font-semibold uppercase tracking-wider text-muted">
                  Claude (cloud)
                </th>
                <th scope="col" className="py-2 text-xs font-semibold uppercase tracking-wider text-muted">
                  Local model
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {[
                ["Runs on", "Google's servers", "OpenAI's servers", "Anthropic's servers", "Your GPU, in this tab"],
                ["Key needed", "Yes — your own", "Yes — your own", "Yes — your own", "None"],
                ["Cost", "Free tier, then Google's rates", "Billed to your OpenAI account", "Billed to your Anthropic account", "Your electricity"],
                ["Your letter leaves this device", "Yes, to Google", "Yes, to OpenAI", "Yes, to Anthropic", "No"],
                ["Works offline", "No", "No", "No", "Yes, once downloaded"],
                ["Setup", "Paste a key", "Paste a key", "Paste a key", "One click, ~400 MB"],
                ["Draft quality", "Full-length, well argued", "Full-length, well argued", "Full-length, well argued", "Shorter and blunter"],
                ["Speed", "Seconds per step", "Seconds per step", "Seconds per step", "Depends on your GPU"],
                ["Appeal deadline maths", "Reliable", "Reliable", "Reliable", "Check it by hand"],
              ].map(([label, gemini, openai, claude, local]) => (
                <tr key={label}>
                  <th scope="row" className="py-2.5 pr-4 text-left text-xs font-semibold text-ink">
                    {label}
                  </th>
                  <td className="py-2.5 pr-4 text-muted">{gemini}</td>
                  <td className="py-2.5 pr-4 text-muted">{openai}</td>
                  <td className="py-2.5 pr-4 text-muted">{claude}</td>
                  <td className="py-2.5 text-muted">{local}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* -------------------------------- settings ------------------------------- */}
      <section id="ai-settings" className="card mt-8 scroll-mt-6 p-5" aria-labelledby="settings-heading">
        <h2 id="settings-heading" className="text-sm font-semibold">
          Choose, and download
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-muted">
          Pick any cloud provider — Gemini, OpenAI or Anthropic — and paste its key, or pick a local
          model and press{" "}
          <strong className="text-ink">Download &amp; use</strong> — the whole thing is one click and
          the browser keeps it for next time. The same panel sits inside the app, so you never have to
          come back here.
        </p>
        <div className="mt-5">
          <AISettings config={config} onChange={onChange} />
        </div>
      </section>

      {/* -------------------------------- research ------------------------------- */}
      <section className="mt-12" aria-labelledby="research-heading">
        <h2 id="research-heading" className="text-sm font-semibold">
          What we looked at, and why this pair
        </h2>
        <ul className="mt-4 space-y-3">
          {RESEARCH.map((entry) => (
            <li
              key={entry.name}
              className={`card border-l-4 p-4 ${entry.chosen ? "border-l-ok" : "border-l-line"}`}
            >
              <div className="flex flex-wrap items-center gap-2">
                <Icon
                  path={entry.chosen ? ICONS.check : ICONS.cross}
                  className={`h-4 w-4 ${entry.chosen ? "text-ok" : "text-muted"}`}
                />
                <h3 className="text-sm font-semibold text-ink">{entry.name}</h3>
                <span
                  className={`rounded-md px-1.5 py-0.5 text-[0.625rem] font-bold uppercase tracking-wide ${
                    entry.chosen ? "bg-ok/15 text-ok" : "bg-raised text-muted"
                  }`}
                >
                  {entry.chosen ? "In the build" : "Passed over"}
                </span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-muted">
                <span className="font-semibold text-ink">Where: </span>
                {entry.where}
                <span className="mx-1.5 text-line">·</span>
                <span className="font-semibold text-ink">Needs: </span>
                {entry.needs}
              </p>
              <p className="mt-2 text-sm leading-relaxed text-ink">{entry.verdict}</p>
            </li>
          ))}
        </ul>
      </section>

      {/* ------------------------------ local models ----------------------------- */}
      <section className="mt-12" aria-labelledby="models-heading">
        <h2 id="models-heading" className="text-sm font-semibold">
          The local model Overrule ships
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-muted">
          One deliberate choice: the smallest build in the WebLLM catalogue, around 400 MB, which runs
          on integrated graphics as well as a discrete card. Small download, one click, no key — that
          matters more here than a bigger model. Its id is checked against the WebLLM build bundled
          with Overrule before anything downloads, so a stale entry fails with a sentence rather than a
          half-finished download.
        </p>
        <div
          className="mt-4 overflow-x-auto rounded-lg"
          role="region"
          aria-label="Local models available for download, scrollable"
          tabIndex={0}
        >
          <table className="w-full min-w-[40rem] border-collapse text-sm">
            <caption className="sr-only">Local models available for download</caption>
            <thead>
              <tr className="border-b border-line text-left">
                <th scope="col" className="py-2 pr-4 text-xs font-semibold uppercase tracking-wider text-muted">Model</th>
                <th scope="col" className="py-2 pr-4 text-xs font-semibold uppercase tracking-wider text-muted">Params</th>
                <th scope="col" className="py-2 pr-4 text-xs font-semibold uppercase tracking-wider text-muted">Download</th>
                <th scope="col" className="py-2 pr-4 text-xs font-semibold uppercase tracking-wider text-muted">Context</th>
                <th scope="col" className="py-2 text-xs font-semibold uppercase tracking-wider text-muted">Best for</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {LOCAL_MODELS.map((model) => (
                <tr key={model.id}>
                  <th scope="row" className="py-2.5 pr-4 text-left text-xs font-semibold text-ink">
                    {model.label}
                    {model.recommended && <span className="ml-1.5 text-accent">·  pick this one</span>}
                  </th>
                  <td className="py-2.5 pr-4 tabular-nums text-muted">{model.params}</td>
                  <td className="py-2.5 pr-4 tabular-nums text-muted">~{formatMb(model.downloadMb)}</td>
                  <td className="py-2.5 pr-4 tabular-nums text-muted">{formatTokens(model.contextTokens)}</td>
                  <td className="py-2.5 text-muted">{model.fit}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* --------------------------------- limits -------------------------------- */}
      <section className="mt-12" aria-labelledby="limits-heading">
        <h2 id="limits-heading" className="text-sm font-semibold">
          What a local model will and won't do
        </h2>
        <ul className="mt-4 space-y-3 text-sm leading-relaxed text-muted">
          <li>
            <strong className="text-ink">WebGPU is required.</strong> Chrome and Edge 121+ on desktop,
            or Chrome on a recent Android device. Safari's support is arriving but not dependable yet,
            and Firefox needs it switched on.
          </li>
          <li>
            <strong className="text-ink">Model size is real.</strong> {formatMb(LOCAL_MODELS[0].downloadMb)}{" "}
            for the smallest, {formatMb(LOCAL_MODELS[LOCAL_MODELS.length - 1].downloadMb)} for the
            largest. It is a one-time download, cached by the browser, and removable from the settings
            above.
          </li>
          <li>
            <strong className="text-ink">Small models drift.</strong> The one you pick shapes its
            replies with a JSON grammar, and Overrule repairs any field the model skips — but expect
            shorter arguments, blunter wording and the occasional re-run. Nothing is filed without
            your reading it.
          </li>
          <li>
            <strong className="text-ink">Nothing leaves your machine.</strong> No key, no account, no
            analytics, no server of ours. The only network request is fetching the weights from the
            model CDN.
          </li>
        </ul>
      </section>

      <section className="card mt-10 p-5">
        <h2 className="text-sm font-semibold">About cloud keys</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          A key typed into a page is a key anyone with devtools can read. That is a fair trade for your
          own laptop with your own key; it is not a fair way to host Overrule for other people. Before
          you put this on a public domain for others to use, move the cloud calls behind a server
          function and keep each key in secret storage. Until then, use local models — they need no key
          at all.
        </p>
      </section>
    </main>
  );
}
