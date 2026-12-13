# Overrule

![Overrule — turn a denial into a filing-ready appeal](cover.png)

**Turn a health-insurance claim denial into a filing-ready appeal — then let the payer's side of the
table try to refuse it.**

You paste a denial notice. Overrule reads it, decodes the payer's reason code against a curated
knowledge base, drafts the medical-necessity argument, and hands you back a letter you can file —
plus the list of records you still need to chase before the deadline. Then **Adverse Reviewer**
re-reads that draft as the plan's own appeals reviewer, instructed to find every defensible reason
to uphold the denial, scores how well the letter survives, and names what has to change.

It runs entirely in your browser: Vite, React and one model call per step — on a cloud provider (Gemini, OpenAI or Anthropic) with a
key you supply, or on a small model you download into the page in one click and run on your own GPU.
No backend in either case.

**Live demo:** https://over-rule.vercel.app/ · **Source:** https://github.com/theredhacker0345/OverRule · **Video presentation:** [`demo-presentation.mp4`](demo-presentation.mp4) · **Slide deck:** [`slides/Overrule-Pitch.pdf`](slides/Overrule-Pitch.pdf)

---

## The one-line pitch, and the one-paragraph pitch

**Short:** *Overrule turns a health-insurance claim denial into a filing-ready appeal — and then attacks it
the way the payer will, before you file.*

**Long:** *Overrule is a browser-based agent for appealing health-insurance denials. It parses the denial
letter, grounds the printed reason code against a curated knowledge base, drafts the medical-necessity
argument and builds the records checklist you need before the filing deadline — five schema-constrained
model calls, each inspectable and each labelled as knowledge-base-grounded or model-reasoned. The fifth
call is the one that matters: a hostile reviewer, on the plan's side, whose job is to find the reasons to
uphold the denial. It returns a verdict, a strength score out of 100, and a list of objections with the
criterion it would lean on and the fix that removes it — then rewrites the letter to answer them.*

---

## Why "Overrule"

A payer's denial is a ruling. An appeal is the act of overturning it. The name is the verb, and the
whole product does one thing: it puts a defensible argument in front of the payer's own criteria.

(The runner-up was *Reversal* — the industry term for a won appeal — but it reads as a description,
not a name.)

---

## The agent loop

Each step is a separate, schema-constrained model call. Step 2 is retrieval-augmented; the rest build
on its output. Steps 1–4 win the argument. Step 5 tries to take it away from you.

| # | Step | What it does | What you get |
|---|------|--------------|--------------|
| 1 | **Parse the claim** | Reads the raw letter. Never guesses — absent fields come back empty. | Payer, patient, provider, claim number, dates, billed amount, the reason code as printed, the appeal deadline, and a one-sentence summary in plain English. |
| 2 | **Ground the reason code** | Looks the code up in the curated knowledge base and feeds the matching entry to the model as authoritative context. | Plain meaning, the real mechanism behind the denial, an appeal-strength rating, the arguments that decide it, ordered strategy, and the evidence required. |
| 3 | **Draft the appeal** | Writes the letter from the parsed claim, the decoded denial and the knowledge-base grounding. | A 350–550 word appeal with bracketed placeholders for anything you didn't supply — identifiers up top, a direct rebuttal, a medical-necessity case, and explicit requests for reprocessing, peer-to-peer review and external review. |
| 4 | **Build the checklist** | Turns the decoded denial into a to-do list. | A deadline warning, 4–7 records with *why* each matters and *how* to obtain it, and the next actions in order. |
| 5 | **Adverse review** | Hands the finished draft to a reviewer employed by the payer, with instructions to withhold it. | A verdict (*upheld / partially upheld / overturned as drafted*), a strength score out of 100 with a meter, the reviewer's rationale in the plan's voice, objections graded **fatal / material / minor** — each with the verbatim quote it targets, the criterion the reviewer leans on and the fix required — the plan's demands before it reconsiders, and a rewrite that answers every objection. |

### Grounding, not guessing

`src/data/reasonCodes.ts` holds **24 curated entries** covering the claim adjustment reason codes that
actually show up on real denials — `CO-16` (missing information), `CO-29` (timely filing), `CO-50`
(medical necessity), `CO-97` (bundled service), `CO-197` (prior authorisation), `PR-1`/`PR-2`/`PR-3`
(patient responsibility), and so on. Each entry carries why payers apply it, the arguments that win,
and the evidence to attach.

The UI badges every result **grounded in KB** or **model-reasoned**, so you always know whether the
advice came from the curated set or was reasoned on the fly. Unmatched codes are never silently
passed off as authoritative.

### Why the hostile reviewer

A draft that only argues for you is a draft that has never been tested. The Adverse Reviewer is given
the plan's interest rather than yours: it must name the criterion it would rely on, quote the exact
passage it is attacking (or mark `[omission]` when the flaw is silence), and grade each objection by
how much damage it does. It cannot invent clinical facts or plan terms, so the findings are answerable
in the letter itself.

---

## Where the thinking happens — cloud or local

The five steps are provider-agnostic. The provider decides where your letter physically goes and how
sharp the drafts are; it never changes the loop.

| | Gemini in the cloud | Local model |
|---|---|---|
| Runs on | Google's servers | Your GPU, in this tab, via WebGPU |
| Key | Your own, in this browser | None |
| Your letter leaves the device | Yes, to Google | No |
| Offline | No | Yes, once the weights are cached |
| Setup | Paste a key | One click, ~400 MB |
| Draft quality | Full-length, well argued | Shorter and blunter |

Pick either in **AI options** — a disclosure in the input panel of the app, or the full page at `#/ai`.

### Research: which local runtime, and why

The local side has to satisfy four constraints at once: **no install, one-click download, structured
JSON out, and nothing leaving the device.** What we compared:

| Option | Verdict |
|--------|---------|
| **MLC WebLLM** (`@mlc-ai/web-llm`) — chosen | Quantised weights on WebGPU, a maintained prebuilt model list carrying exact download and VRAM metadata, load-progress callbacks, weights cached so the second run starts instantly, and `response_format` that accepts a JSON Schema as a decoding grammar. That last one is what makes a 1.5B model usable for shaped output. |
| Transformers.js / ONNX Runtime Web — passed over | Runs browser models well, but you assemble the chat template, quantisation and sampling yourself, and the small ONNX models we tried held a written brief worse than the WebLLM builds of the same size. |
| Ollama / LM Studio — passed over | The best model choice and speed, but it is a desktop install behind a local server. It cannot be a one-click download in a browser tab. |
| Chrome's built-in Prompt API (Gemini Nano) — passed over | Nothing to download, but Chrome-only, gated behind an origin trial, and no control over the model. |
| OpenAI / Anthropic APIs — wired up (bring your own key) | Supported as cloud providers alongside Gemini. Their keys authorise billable calls and are kept in this browser's `localStorage` — fine for personal use, but put them behind a small server proxy before hosting for other people with a key you own. |

### The model you can download

One build, chosen for size: the smallest thing WebLLM ships, ~400 MB, which runs on integrated
graphics as well as a discrete card. A tiny model you actually download beats a good one nobody
waits for. The WebLLM id is re-checked at load time, so a catalogue entry the library no longer ships
fails with a sentence instead of a half-finished download.

| Model | Params | Download | Context | Best for |
|-------|--------|----------|---------|----------|
| Qwen2.5 0.5B | 0.5B | ~400 MB | 4k | Reading a notice, filling the fields, and a shorter first draft on almost any machine |

### How the one-click download works

1. Press **Download & use** on a model card.
2. WebLLM fetches the weights from the model CDN and streams a percentage into the UI — the bar on the
   card, and the one above **Build appeal** if the model happens to load mid-run.
3. The weights land in this browser's cache. Every later run skips the download entirely, offline
   included.
4. **Remove** deletes the cached weights and unloads the model. Nothing is left behind.

Two details worth knowing, both handled for you:

- **Quantisation is chosen for your GPU.** The listed builds are `q4f16_1` — half-precision shaders,
  smaller and faster. If your adapter lacks the `shader-f16` feature, Overrule loads the `q4f32_1`
  build of the same weights instead: a little larger and slower, but it runs. The panel tells you
  which you'll get before you download.
- **The small model is fenced in.** Its reply is constrained by a JSON grammar generated from the
  same schema Gemini uses, it is shown a filled-out skeleton of the answer, and any field it skips is
  repaired before the UI ever maps over it. It still writes shorter, blunter letters — check every
  date and code by hand before filing.

---

## Getting started

Node 20+ and a WebGPU browser for the local path (Chrome or Edge 121+ on desktop). A Gemini key is
optional — it is only needed if you choose the cloud.

```bash
npm install
npm run dev        # http://localhost:5173
```

Then:

1. Paste a denial notice — or press **Load sample** to drop in a real-world `CO-50` medical-necessity
   denial.
2. Open **AI options** in the input panel and pick a brain: paste a Gemini key, or press
   **Download & use** on a local model — one click, no key, cached for next time.
3. Press **Build appeal** and watch the four steps resolve.
4. Press **Run adverse review** to see what the plan's reviewer would do with it, then **Patch the
   letter with these fixes** to answer every objection.

```bash
npm run build      # production bundle into dist/
npm run preview    # serve the built bundle
```

### Deployment

The production build is deployed at **https://over-rule.vercel.app/**. It is a fully static
Vite build — no server, no environment variables and no build-time secrets are required.
Any static host works: connect the repository to Vercel and keep the default Vite settings,
or upload `dist/` directly. Asset paths are relative (`base: './'`) and navigation uses hash
routes, so no SPA rewrite rules are needed.

---

## Bring your own key, or bring no key at all

**Local path.** There is nothing to leak. The model runs in the page, needs no key and makes no
request except for its own weights, which come from a public model CDN. If you are appealing your
own denial and would rather not paste a key anywhere, this is the one to pick.

**Cloud path.** The Gemini key is entered at runtime, kept in this browser's `localStorage`
(`overrule.gemini-key`, with a one-time fallback to the older `appealaid.gemini-key`), and sent only to
Google. There is no backend, so the key never reaches a server of ours.

Provider and model choices are remembered in `overrule.provider` and `overrule.local-model`, so the
app opens on the brain you last used.

That cloud trade-off is fine for personal or local use. **It is not fine for a public deployment with a
key you own:** anything shipped to a browser is readable by anyone who opens devtools. Before you host
Overrule for other people, move the Gemini calls behind a server function (a Supabase Edge Function
works well), keep the key in secret storage, and have the frontend call your function instead. The local
models need no such work — that is part of why they are here.

---

## Pages

Three pages and one app, all served from `index.html` as plain anchor routes — new pages cost one hash
branch, no router dependency, and the in-page `#how` anchor keeps working.

| Route | Page | What it covers |
|-------|------|----------------|
| `#/ai` | AI options | Cloud versus local side by side, the research table above (what was compared and why), every downloadable model with its size and caveats, how the one-click download behaves, honest limits, and the same settings panel as the app so a model can be downloaded straight from the page. Aliases: `#/models`, `#/options`. |
| `#/privacy` | Privacy policy | The short version, what you type in and where it goes, the browser storage keys, third parties (Gemini API when you use the cloud path, the model CDN when you download weights, Google Fonts), what is *not* collected, your choices, children, security, changes, contact. Written to match the build: no accounts, no cookies, no analytics, no server of ours. |
| `#/terms` | Terms and conditions | Scope of the tool (a drafting aid, not a payor, provider, law firm or advocacy service), eligibility, your responsibilities, your API key and costs, acceptable use, model output and no professional advice, ownership, no warranty, limitation of liability, changes, governing law, severability. |

Square-bracketed items (`[contact email]`, `[jurisdiction]`, `[venue]`) are launch placeholders and
each legal page carries that note at its foot. This is plain-language drafting, not attorney-reviewed
terms.

---

## Design

White and cream, with a warm clay accent — no blue-violet anywhere in the palette.

| Token | Light | Dark | Used for |
|-------|-------|------|----------|
| `--bg` (canvas) | `#f8f5ef` cream | `#14100c` | page ground, with two soft radial washes |
| `--surface` | `#ffffff` | `#1c1712` | cards, field fills |
| `--raised` | `#f3ede2` | `#251f18` | inset panels, chips, skeletons |
| `--line` | `#e7dfd2` | `#352c22` | borders |
| `--text` (`--ink`) | `#1d1915` | `#f4efe5` | body and headings |
| `--muted` | `#6e6559` | `#a99f8e` | secondary text |
| `--primary` | `#1f1a15` espresso ink | `#f4efe5` | buttons, filled step markers |
| `--accent` | `#a8452a` clay | `#e0895f` | focus rings, emphasis, eyebrow labels, 0–100 meter accents |
| `--ok` / `--warn` / `--err` | `#2f6b3f` / `#96620f` / `#a8281c` | lighter | appeal strength, severity grades, verdict stamp |

All of it lives as `@theme` tokens in `src/index.css`, and the brand mark uses the same family: an
espresso tile, cream strokes and a clay half-line.

---

## Project structure

```
index.html                       Fonts, favicon, theme colour, mount point
public/icon.svg                  Hand-authored brand mark (also the favicon)
src/main.tsx                     React entry
src/App.tsx                      The five-step loop, prompts, JSON schemas, chrome, nav and hash routes
src/components/AIPage.tsx        The #/ai page — cloud vs local, the research, every model, the settings
src/components/AISettings.tsx    Provider picker, Gemini key field, local model cards and downloads
src/components/AdverseReview.tsx Step 5 — hostile reviewer prompt, schemas, verdict, meter, findings
src/components/LegalPages.tsx    Privacy policy and terms and conditions
src/components/BrandMark.tsx     SVG brand mark as a React component
src/index.css                    Tailwind v4 theme tokens, cream palette, base components
src/lib/ai.ts                    The single door for both brains: schemas, JSON repair, dispatch
src/lib/webllm.ts                WebGPU probe, model loading, download progress, cache, local calls
src/lib/models.ts                The local model catalogue, checked against WebLLM's prebuilt list
src/lib/errors.ts                One error type and one human-message path for every model call
src/lib/providers/google.ts      Gemini REST client with structured-output schemas
src/lib/providers/openai.ts      OpenAI REST client with structured-output schemas
src/lib/providers/anthropic.ts   Anthropic REST client with structured-output schemas
src/lib/providers/index.ts       Provider registry — add a cloud here
src/data/reasonCodes.ts          The curated knowledge base (24 codes)
src/data/sampleDenial.ts         Sample denial letter for the "Load sample" button
```

The original product spec lives outside this repository. To add another cloud provider, implement the `CloudProvider` interface in `src/lib/providers/types.ts` and register it in `src/lib/providers/index.ts`.

---

## Stack

- **Vite 7** + **React 18** + **TypeScript 5.9**
- **Tailwind CSS v4** — palette and typography live as `@theme` tokens in `src/index.css`
- **Gemini 2.5 Flash** via REST, using `responseMimeType: application/json` and a per-step
  `responseSchema` so every step returns shape-guaranteed JSON
- **WebLLM 0.2.89** (`@mlc-ai/web-llm`) for the local path, imported lazily — the app's own bundle is
  253 kB and the 6.2 MB runtime, xgrammar and worker code split into a separate chunk that loads only
  when you actually run a local model
- **Inter** for UI, **Newsreader** for the display type and the drafted letter
- No UI kit and no router — the primitives and the three anchor routes are hand-rolled

---

## The mark

`public/icon.svg` is hand-authored SVG, not a generated bitmap: a rounded tile with an arrow driven up
through the payer's ruling line. The line is split down the middle and its left half drained of
colour — the ruling is what gets overturned. Two rules shape the drawn line: it must still read at
16px in a browser tab, and it must not be a gavel or a set of scales.

---

## Limits

- The knowledge base covers 24 codes. Anything else is reasoned from the payer's wording and standard
  claims practice, and labelled as such.
- The adverse review is a model role-play, not the payer's actual reviewer. It is a stress test, not a
  prediction — use it to find weak passages, not to forecast a decision.
- One appeal at a time. Nothing is saved — close the tab and the draft is gone.
- Local runs need WebGPU, a GPU with a few GB free, and a one-time download. The smallest model still
  drifts from the JSON shape now and then, and every local draft is shorter than the cloud one. The
  repair pass stops it breaking the UI, not from being mediocre.
- The drafted letter is a starting document for human review, and it says so. **Not medical or legal
  advice.**

## Possible next steps

- Upload a PDF or photo of the notice and extract the text client-side
- A countdown to the appeal deadline that escalates as it approaches
- Export the finished appeal as `.docx`
- Payer-specific rules and appeal addresses
- A second review pass over the revised draft, scored against the first
- A small server proxy (Supabase Edge Function) so OpenAI- and Anthropic-class models can be offered
  without a key ever reaching the browser

---

## Disclaimer

Overrule produces draft correspondence for human review. It does not provide medical or legal advice,
and it does not guarantee any particular outcome on appeal. Verify every fact against the payer's
notice and your own records before filing.
