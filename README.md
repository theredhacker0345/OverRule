# Overrule

![Overrule — health-insurance claim appeals, stress-tested before you file](cover.png)

[![Live demo](https://img.shields.io/badge/Live%20demo-vercel.app-000000?logo=vercel&logoColor=white)](https://over-rule.vercel.app/)
[![Build time](https://img.shields.io/badge/Built%20in-%F0%9F%9A%80%202%20hours-a8452a)](#built-in-two-hours)
[![Stack](https://img.shields.io/badge/Stack-Vite%20%7C%20React%20%7C%20TypeScript-3178c6?logo=typescript&logoColor=white)](#stack)
[![Hackathon](https://img.shields.io/badge/Agent%20Stack%2048-AI%20Agents%20%26%20Tools-4F46E5)](https://lablab.build/ai-hackathons/agent-stack-48-ai-agents-hackathon)
[![License: Apache-2.0](https://img.shields.io/badge/License-Apache%202.0-blue?logo=apache)](LICENSE)

**Turn a health-insurance claim denial into a filing-ready appeal — then let the payer's own reviewer try to refuse it.**

Overrule is a browser-based agent for appealing health-insurance claim denials. It parses the denial letter,
grounds the printed reason code against a curated knowledge base, drafts the medical-necessity argument,
builds the records checklist you need before the filing deadline, and then runs a fifth, adversarial call:
a hostile reviewer instructed to find every defensible reason to uphold the denial. It returns a verdict,
a strength score out of 100, graded objections with the exact fix for each, and a rewritten letter that
answers them.

It runs entirely in the browser. There is no backend, no account, no analytics, and no server that sees
your letter. Choose a cloud provider with a key you supply, or download a small model once and run it
locally on your own GPU.

---

## Built in two hours

This project was compressed from a 48-hour build window into roughly two hours. The hackathon was
rediscovered late, so the work was deliberately narrowed to one job done end to end: a working agent,
an honest demo, and a complete submission — not a broad product surface.

What that constraint produced:

- A five-step agent loop with schema-constrained output at every call
- A curated 24-code knowledge base with explicit grounding labels
- Three cloud providers and a local WebGPU model behind one interface
- Privacy and terms pages written to match the actual build
- A live deployment, a narrated and captioned video, and a pitch deck

The scope is intentionally tight. The limits are documented in [Limits](#limits), and the design
decisions behind them are explained below.

---

## Alignment with the judging criteria

The event scores four criteria equally. This table points to evidence that can be checked in the
repository or the live demo, rather than to claims about the project.

| Criterion | What is evidenced here |
| --- | --- |
| **Application of technology (25%)** | Five independently schema-constrained calls, a 24-entry retrieval layer, three cloud providers behind one interface, a lazily loaded WebGPU model, JSON repair, and a static deployment with no backend. See [`src/lib/ai.ts`](src/lib/ai.ts), [`src/lib/providers/`](src/lib/providers/), [`src/lib/webllm.ts`](src/lib/webllm.ts) and [`src/data/reasonCodes.ts`](src/data/reasonCodes.ts). |
| **Presentation (25%)** | A working browser demo, a 6-slide deck, a 69-second narrated and captioned video, a hand-authored cover, in-app disclosure pages, and a README that documents limits as carefully as features. |
| **Business value (25%)** | A high-stakes, deadline-driven document task with a clear user, a defined workflow and plausible distribution paths — detailed in [Who this is for](#who-this-is-for). |
| **Originality (25%)** | The fifth call is an adversarial reviewer working from the payer's criteria, not another supportive draft. Every result is labelled as knowledge-base-grounded or model-reasoned, so the agent never hides uncertainty. |

---

## Submission

| Item | Link |
| --- | --- |
| Live demo | [over-rule.vercel.app](https://over-rule.vercel.app/) |
| Source code | [github.com/theredhacker0345/OverRule](https://github.com/theredhacker0345/OverRule) |
| Video presentation | [demo-presentation.mp4](demo-presentation.mp4) — narrated, captioned, 69s |
| Slide deck | [slides/Overrule-Pitch.pdf](slides/Overrule-Pitch.pdf) — 6 slides, 16:9 |
| Cover image | [cover.png](cover.png) |
| Demo platform | Vercel (static Vite build) |
| Technologies used | Vite, React, TypeScript, Tailwind CSS, WebLLM, Google Gemini, OpenAI, Anthropic |

### Why commits continued after submission

The submission was filed before the deadline. The commits that followed were limited to **documentation,
presentation assets and deployment verification**. No new features, prompts, schemas, model calls or
product claims were added after submission, so the project judges review is the project that was submitted.

Specifically:

- The submission links to this repository and to the live demo; both had to stay reachable and accurate
  for the entire review window.
- The final cover image and captioned video were placed in the repo so the linked presentation assets
  match the files submitted to the platform.
- An unused GitHub Pages workflow (which failed because Pages was not enabled on the repository) was
  removed, and the Vercel build settings were made explicit in [`vercel.json`](vercel.json). The live URL
  was verified to serve the same production bundle as `main`.
- README corrections brought the documentation in line with the code — provider names, file paths and
  step counts had drifted during the compressed build.

This is normal post-submission housekeeping for a link-based submission, not a change to the judged scope.

---

## Who this is for

**Primary user.** A patient or family member who has just received an insurance denial, has a filing
deadline, and does not know which code was used, what evidence matters, or how to structure the appeal.

**Why now.** A denial starts a deadline-driven document workflow. Today it is handled either by the
patient alone, with a generic chatbot, or through paid advocacy and legal services. The first two are
ungrounded; the third is expensive and slow.

**What Overrule changes.** It turns the denial into a structured case: decoded reason, drafted letter,
evidence checklist, and an adversarial review that exposes weak passages before filing. The user keeps
control of every fact — bracketed placeholders force missing information to be filled by a human.

**Where value accrues.** Direct-to-consumer per appeal; employer and broker benefit tools; provider
revenue-cycle teams handling high denial volumes. These are distribution hypotheses, not claims of
traction: the prototype has no users and no revenue.

**Alternatives and the difference.** Generic chat assistants produce fluent letters without knowing the
payer's reason codes. Static templates cannot adapt to the denial. Legal services can appeal well but
cost far more. Overrule's difference is the combination of curated grounding, an adversarial stress test,
and a local path that keeps the letter on the device.

### Review in five minutes

1. Open the [live demo](https://over-rule.vercel.app/) and press **Load sample**.
2. Open **AI options** to see cloud versus local, then press **Build appeal**.
3. Press **Run adverse review** and inspect the graded objections and rewrite.
4. Read [`src/data/reasonCodes.ts`](src/data/reasonCodes.ts) for the grounding layer.
5. Watch the [captioned video](demo-presentation.mp4) or skim the [deck](slides/Overrule-Pitch.pdf).

---

## The agent loop

Each step is a separate, schema-constrained model call. Step 2 is retrieval-augmented; the rest build on
its output. Steps 1–4 win the argument. Step 5 tries to take it away from you.

```mermaid
flowchart LR
    A[Denial notice] --> B[1 · Parse]
    B --> C[2 · Ground code]
    C --> D[3 · Draft appeal]
    D --> E[4 · Records checklist]
    E --> F[5 · Adverse review]
    KB[(24-code knowledge base)] --> C
    F --> G[Verdict · score · objections · rewrite]
```

| # | Step | What it does | What you get |
| --- | --- | --- | --- |
| 1 | **Parse the claim** | Reads the raw letter. Never guesses — absent fields come back empty. | Payer, patient, provider, claim number, dates, billed amount, the reason code as printed, the appeal deadline, and a plain-English summary. |
| 2 | **Ground the reason code** | Looks the code up in the curated knowledge base and feeds the matching entry to the model as authoritative context. | Plain meaning, real mechanism behind the denial, appeal-strength rating, the arguments that decide it, ordered strategy and required evidence. |
| 3 | **Draft the appeal** | Writes from the parsed claim, decoded denial and knowledge-base grounding. | A 350–550 word appeal with bracketed placeholders for missing facts, a direct rebuttal, a medical-necessity case, and explicit requests for reprocessing, peer-to-peer and external review. |
| 4 | **Build the checklist** | Turns the decoded denial into a to-do list. | A deadline warning, 4–7 records with *why* each matters and *how* to obtain it, and next actions in order. |
| 5 | **Adverse review** | Hands the draft to a reviewer employed by the payer, instructed to withhold it. | Verdict (*upheld / partially upheld / overturned as drafted*), 0–100 score, objections graded **fatal / material / minor** — each with the verbatim quote, the criterion relied on and the fix — the plan's demands, and a rewrite answering every objection. |

### Grounding, not guessing

`src/data/reasonCodes.ts` holds **24 curated entries** covering the codes that actually appear on real
denials — `CO-16` (missing information), `CO-29` (timely filing), `CO-50` (medical necessity), `CO-97`
(bundled service), `CO-197` (prior authorisation), `PR-1`/`PR-2`/`PR-3` (patient responsibility), and so on.
Each carries why payers apply it, the arguments that win, and the evidence to attach.

Every result is badged **grounded in KB** or **model-reasoned**. An unmatched code is never silently
passed off as authoritative.

### Why the hostile reviewer

A draft that only argues for you has never been tested against the other side's criteria. The Adverse
Reviewer is given the plan's interest rather than yours: it must name the criterion it would rely on,
quote the exact passage it attacks (or mark `[omission]` when the flaw is silence), and grade each
objection by the damage it does. It cannot invent clinical facts or plan terms, so its findings are
answerable in the letter itself. It is a stress test, not a prediction of the payer's decision.

---

## Architecture

```
Denial text ──► parse ──► ground ──► draft ──► checklist ──► adverse review
                  └──────────── schema + repair ────────────┘
                                   │
                    ┌──────────────┴──────────────┐
                    ▼                             ▼
        Cloud provider (BYOK)           Local model (WebGPU)
        Gemini / OpenAI / Anthropic     Qwen2.5 0.5B, ~400 MB
```

The provider decides where the letter physically goes and how the call is shaped; the steps never need
to know which one ran. Adding a cloud means implementing `CloudProvider` in
`src/lib/providers/types.ts` and registering it in `src/lib/providers/index.ts`.

| | Gemini / OpenAI / Anthropic | Local model |
| --- | --- | --- |
| Runs on | Provider servers | Your GPU, in this tab, via WebGPU |
| Key | Your own, in this browser | None |
| Letter leaves the device | Yes, to your chosen provider | No |
| Offline | No | Yes, once weights are cached |
| Setup | Paste a key | One click, ~400 MB |
| Draft quality | Full-length, well argued | Shorter and blunter |

### Structured output by construction

Each call returns shape-guaranteed JSON: Gemini `responseSchema`, OpenAI strict `json_schema` with a
`json_object` fallback, Anthropic tool use, and a WebLLM decoding grammar. A repair pass fills any
field the model skipped before the UI sees it, and all model output renders as text nodes — never HTML —
so malformed output cannot break a view or inject markup.

### Local runtime choice

The local path needed four constraints at once: no install, one-click download, structured JSON out,
and nothing leaving the device.

| Option | Verdict |
| --- | --- |
| **MLC WebLLM** (`@mlc-ai/web-llm`) — chosen | Quantised weights on WebGPU, maintained prebuilt model list with exact download/VRAM metadata, load-progress callbacks, cached weights, and `response_format` accepting a JSON Schema as a decoding grammar. |
| Transformers.js / ONNX Runtime Web | Runs browser models well, but you assemble the chat template, quantisation and sampling yourself; small ONNX models held a written brief worse than WebLLM builds of the same size. |
| Ollama / LM Studio | Best model choice and speed, but a desktop install behind a local server — not a one-click browser download. |
| Chrome Prompt API (Gemini Nano) | Nothing to download, but Chrome-only, origin-trial gated, and no control over the model. |

The listed builds are `q4f16_1`; if the adapter lacks `shader-f16`, Overrule loads the `q4f32_1` build of
the same weights instead. The model id is re-checked against WebLLM's prebuilt catalogue at load time.

---

## Getting started

Node 20+ and a WebGPU browser for the local path (Chrome or Edge 121+ on desktop). A cloud API key is
optional — it is only needed if you choose the cloud path.

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # production bundle into dist/
npm run preview    # serve the built bundle
```

Then:

1. Paste a denial notice — or press **Load sample** to drop in a real-world `CO-50` denial.
2. Open **AI options** and pick a brain: paste a provider key, or press **Download & use** on the local model.
3. Press **Build appeal** and watch the first four steps resolve.
4. Press **Run adverse review**, then **Patch the letter with these fixes** to answer every objection.

### Deployment

The production build is deployed at **https://over-rule.vercel.app/**. It is a fully static Vite build —
no server, no environment variables and no build-time secrets. [`vercel.json`](vercel.json) pins the
framework, build command and output directory; any static host works. Asset paths are relative
(`base: './'`) and navigation uses hash routes, so no SPA rewrite rules are needed.

---

## Key handling and privacy

- **Local path:** nothing is transmitted except the one-time model weight download from the public model CDN.
- **Cloud path:** keys are entered at runtime, kept in this browser's `localStorage` (`overrule.gemini-key`,
  `overrule.openai-key`, `overrule.anthropic-key`) and sent only to the chosen provider. Provider and model
  choices live in `overrule.provider`, `overrule.local-model` and the per-provider model-list caches.
  Those caches store only a partial key fingerprint (length + last four characters) to detect key changes,
  never the full key.
- There is no backend, so no key reaches a server owned by this project.

A browser-supplied key is readable by anyone with devtools on that machine. That is acceptable for
personal use. **It is not acceptable for a public deployment with a key you own:** before hosting Overrule
for other people, move the cloud calls behind a server function (a Supabase Edge Function works well),
keep the key in secret storage, and have the frontend call your function instead. The local path needs no
such work.

---

## Pages

Three pages and one app, served from `index.html` as plain anchor routes — no router dependency.

| Route | Page | Covers |
| --- | --- | --- |
| `#/ai` | AI options | Cloud versus local side by side, the research above, every downloadable model with size and caveats, and the same settings panel as the app. Aliases: `#/models`, `#/options`. |
| `#/privacy` | Privacy policy | What you type in and where it goes, browser storage keys, third parties, what is *not* collected, your choices, children, security, changes, contact. |
| `#/terms` | Terms and conditions | Scope (a drafting aid, not a payer, provider, law firm or advocacy service), eligibility, your API key and costs, acceptable use, model output and no professional advice, ownership, warranty, liability, governing law. |

Square-bracketed items in the legal pages are clearly labelled template defaults for counsel review.
That text is plain-language drafting, not attorney-reviewed terms.

---

## Design

White and cream with a warm clay accent — no blue-violet in the product palette.

| Token | Light | Dark | Used for |
| --- | --- | --- | --- |
| `--bg` | `#f8f5ef` cream | `#14100c` | page ground, soft radial washes |
| `--surface` | `#ffffff` | `#1c1712` | cards, field fills |
| `--raised` | `#f3ede2` | `#251f18` | inset panels, chips, skeletons |
| `--line` | `#e7dfd2` | `#352c22` | borders |
| `--text` | `#1d1915` | `#f4efe5` | body and headings |
| `--primary` | `#1f1a15` | `#f4efe5` | buttons, filled step markers |
| `--accent` | `#a8452a` clay | `#e0895f` | focus rings, emphasis, eyebrows, score meter |
| `--ok` / `--warn` / `--err` | `#2f6b3f` / `#96620f` / `#a8281c` | lighter | appeal strength, severity grades, verdict stamp |

Tokens live as `@theme` declarations in `src/index.css`. `public/icon.svg` is hand-authored: an espresso
tile with an arrow driven up through the payer's ruling line, whose left half is drained of colour.

---

## Project structure

```
LICENSE                          Apache-2.0 license text
NOTICE                           Attribution notice
cover.png                        Submission cover image
demo-presentation.mp4            Narrated and captioned video presentation
captions.srt                     Standalone subtitles for the video
slides/Overrule-Pitch.pdf        6-slide pitch deck
vercel.json                      Explicit Vercel build configuration
index.html                       Fonts, favicon, theme colour, mount point
public/icon.svg                  Hand-authored brand mark and favicon
src/main.tsx                     React entry
src/App.tsx                      Five-step loop, prompts, schemas, chrome, nav, hash routes
src/components/AIPage.tsx        #/ai — cloud vs local, research, models, settings
src/components/AISettings.tsx    Provider picker, key fields, local model cards and downloads
src/components/AdverseReview.tsx Step 5 — hostile reviewer prompt, verdict, meter, findings
src/components/LegalPages.tsx    Privacy policy and terms and conditions
src/components/BrandMark.tsx     SVG brand mark as a React component
src/index.css                    Tailwind v4 theme tokens and base components
src/lib/ai.ts                    Single door for every brain: schemas, repair, dispatch
src/lib/providers/               Provider registry and Gemini / OpenAI / Anthropic clients
src/lib/webllm.ts                WebGPU probe, model loading, progress, cache, local calls
src/lib/models.ts                Local model catalogue, checked against WebLLM's prebuilt list
src/lib/aiStorage.ts             Browser persistence for keys and choices
src/lib/schema.ts                JSON parsing and field repair
src/data/reasonCodes.ts          Curated knowledge base (24 codes)
src/data/sampleDenial.ts         Sample denial for the Load sample button
```

---

## Stack

- **Vite 7** + **React 18** + **TypeScript 5.9**
- **Tailwind CSS v4** — palette and typography as `@theme` tokens
- **Gemini 2.5 Flash**, **OpenAI** and **Anthropic Claude** via REST with structured-output schemas
- **WebLLM 0.2.89** (`@mlc-ai/web-llm`) for the local path, imported lazily so the 6.2 MB runtime and
  worker code load only when a local model is actually used
- **Inter** for UI, **Newsreader** for display type and the drafted letter
- No UI kit, no router, no backend

---

## Limits

- The knowledge base covers 24 codes. Anything else is reasoned from the payer's wording and standard
  claims practice, and labelled as such.
- The adverse review is a model role-play, not the payer's actual reviewer. Use it to find weak passages,
  not to forecast a decision.
- One appeal at a time. Nothing is saved server-side — close the tab and the draft is gone.
- Local runs need WebGPU, a GPU with a few GB free, and a one-time download. The smallest model still
  drifts from the JSON shape now and then; the repair pass stops it breaking the UI, not from being
  mediocre. Check every date and code by hand before filing.
- The drafted letter is a starting document for human review. **Not medical or legal advice.**

### Possible next steps

- PDF or photo upload with client-side text extraction
- Countdown to the appeal deadline that escalates as it approaches
- Export the finished appeal as `.docx`
- Payer-specific rules and appeal addresses
- A second review pass scored against the first
- A small server proxy so OpenAI- and Anthropic-class keys can be offered safely on a hosted deployment

---

## License

Apache License 2.0. See [LICENSE](LICENSE) for the full text and [NOTICE](NOTICE) for attribution.
Copyright 2026 theredhacker0345.

---

## Disclaimer

Overrule produces draft correspondence for human review. It does not provide medical or legal advice and
does not guarantee any particular outcome on appeal. Verify every fact against the payer's notice and your
own records before filing.
