import { useCallback, useEffect, useMemo, useState } from "react";
import { AdverseReview } from "./components/AdverseReview";
import { AIPage } from "./components/AIPage";
import { AISettings } from "./components/AISettings";
import { BrandMark } from "./components/BrandMark";
import { PrivacyPolicy, TermsOfService } from "./components/LegalPages";
import { describeReasonCode, findReasonCode, type ReasonCode } from "./data/reasonCodes";
import { SAMPLE_DENIAL } from "./data/sampleDenial";
import {
  DEFAULT_AI_CONFIG,
  blockedReason,
  providerName,
  providerService,
  runStructured,
  type AiConfig,
} from "./lib/ai";
import { loadAiConfig, saveAiConfig } from "./lib/aiStorage";
import { AiError } from "./lib/errors";
import type { LocalProgress } from "./lib/webllm";

/* ---------------------------------- types --------------------------------- */

interface ParseResult {
  payer: string;
  patientName: string;
  providerName: string;
  claimNumber: string;
  dateOfService: string;
  denialDate: string;
  amountBilled: string;
  reasonCode: string;
  reasonCodeType: string;
  denialSummary: string;
  appealDeadline: string;
  appealRights: string;
}

interface GroundResult {
  code: string;
  category: string;
  plainMeaning: string;
  whyDenied: string;
  appealStrength: string;
  groundedInKb: boolean;
  leveragePoints: string[];
  strategy: string[];
  evidence: string[];
}

interface DraftResult {
  subject: string;
  letter: string;
}

interface ChecklistResult {
  deadlineNote: string;
  documents: { name: string; why: string; howToGet: string }[];
  actions: string[];
}

type StepId = "parse" | "ground" | "draft" | "checklist";
type StepStatus = "pending" | "running" | "done" | "error";

interface StepState {
  status: StepStatus;
  data?: unknown;
  error?: string;
}

const STEPS: { id: StepId; label: string; blurb: string }[] = [
  { id: "parse", label: "Parse the claim", blurb: "Pulling the payer, claim and denial details out of the letter" },
  { id: "ground", label: "Ground the reason code", blurb: "Decoding the denial against the curated code knowledge base" },
  { id: "draft", label: "Draft the appeal", blurb: "Writing the medical-necessity argument and the letter" },
  { id: "checklist", label: "Build the checklist", blurb: "Listing the records still needed before you file" },
];

const IDLE_STATE: Record<StepId, StepState> = {
  parse: { status: "pending" },
  ground: { status: "pending" },
  draft: { status: "pending" },
  checklist: { status: "pending" },
};

/* --------------------------------- schemas -------------------------------- */

const str = { type: "STRING" as const };

const PARSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    payer: str,
    patientName: str,
    providerName: str,
    claimNumber: str,
    dateOfService: str,
    denialDate: str,
    amountBilled: str,
    reasonCode: str,
    reasonCodeType: str,
    denialSummary: str,
    appealDeadline: str,
    appealRights: str,
  },
  required: [
    "payer", "patientName", "providerName", "claimNumber", "dateOfService",
    "denialDate", "amountBilled", "reasonCode", "reasonCodeType", "denialSummary",
    "appealDeadline", "appealRights",
  ],
};

const GROUND_SCHEMA = {
  type: "OBJECT",
  properties: {
    code: str,
    category: str,
    plainMeaning: str,
    whyDenied: str,
    appealStrength: { type: "STRING", description: "One of: strong, moderate, weak" },
    groundedInKb: { type: "BOOLEAN" },
    leveragePoints: { type: "ARRAY", items: str },
    strategy: { type: "ARRAY", items: str },
    evidence: { type: "ARRAY", items: str },
  },
  required: ["code", "category", "plainMeaning", "whyDenied", "appealStrength", "groundedInKb", "leveragePoints", "strategy", "evidence"],
};

const DRAFT_SCHEMA = {
  type: "OBJECT",
  properties: { subject: str, letter: str },
  required: ["subject", "letter"],
};

const CHECKLIST_SCHEMA = {
  type: "OBJECT",
  properties: {
    deadlineNote: str,
    documents: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: { name: str, why: str, howToGet: str },
        required: ["name", "why", "howToGet"],
      },
    },
    actions: { type: "ARRAY", items: str },
  },
  required: ["deadlineNote", "documents", "actions"],
};

/* --------------------------------- prompts -------------------------------- */

const SYSTEM = `You are Overrule, a health-insurance appeals agent for patients and billing staff in the United States.
You write plainly, factually and without hype. You never invent clinical facts, dates, codes or plan terms that are not in the material given to you.
When a field is not stated in the source material, return an empty string rather than guessing.
When a curated knowledge-base entry is supplied, treat it as authoritative grounding and do not contradict it.
You are drafting a document for human review, not giving medical or legal advice.`;

const parsePrompt = (letter: string) =>
  `Extract the key details from this health-insurance denial letter.

Rules:
- Use empty strings for anything not stated. Never guess.
- "reasonCode" must be the payer's own code as printed, e.g. "CO-50" or "PR-1".
- "reasonCodeType" is "CO", "PR" or empty.
- If the letter states an appeal deadline, normalise it to YYYY-MM-DD. If only a window is given (e.g. "60 days from the notice"), write the rule as stated plus the computed date if the notice date is known.
- "denialSummary" is one plain sentence a patient would understand.

DENIAL LETTER:
"""
${letter}
"""`;

const groundPrompt = (parsed: ParseResult, kb: ReasonCode | null) =>
  `Decode this denial and judge how winnable it is.

CLAIM CONTEXT
Payer: ${parsed.payer || "unknown"}
Reason code as printed: ${parsed.reasonCode || "unknown"}
Payer's own wording: ${parsed.denialSummary || "not provided"}

${kb ? `CURATED KNOWLEDGE-BASE ENTRY (authoritative — do not contradict it):\n${describeReasonCode(kb)}` : "No curated knowledge-base entry matched this code. Reason carefully from the payer's own wording and standard US claims practice, and set groundedInKb to false."}

Return:
- the canonical code and its category
- "plainMeaning": what this denial actually means, in patient language
- "whyDenied": the real mechanism behind it
- "appealStrength": one of strong, moderate, weak
- "leveragePoints": the 2-4 sharpest arguments that decide this appeal
- "strategy": the ordered steps to take
- "evidence": the records that must accompany the appeal
Set groundedInKb to true only if a knowledge-base entry was supplied above.`;

const draftPrompt = (parsed: ParseResult, ground: GroundResult, kb: ReasonCode | null) =>
  `Write a filing-ready appeal letter for this denial.

CLAIM CONTEXT
Payer: ${parsed.payer || "the plan"}
Member / patient: ${parsed.patientName || "[Member name]"}
Provider: ${parsed.providerName || "[Provider name]"}
Claim number: ${parsed.claimNumber || "[Claim number]"}
Date of service: ${parsed.dateOfService || "[Date of service]"}
Billed amount: ${parsed.amountBilled || "[Amount]"}
Reason code: ${parsed.reasonCode || ground.code || "[Code]"}
Appeal deadline: ${parsed.appealDeadline || "not stated"}
Appeal rights stated by the payer: ${parsed.appealRights || "not stated"}

DECODED DENIAL
${ground.plainMeaning}
Why it was denied: ${ground.whyDenied}
Strongest arguments: ${ground.leveragePoints.join(" | ")}

${kb ? `GROUNDING (knowledge base):\n${describeReasonCode(kb)}` : ""}

Write the letter body. Requirements:
- Open with the claim identifiers so the appeal is matched to the right file on arrival.
- State clearly that this is a formal appeal of the denial and name the reason code.
- Rebut the payer's stated rationale directly and in order, using the arguments above.
- Make the medical-necessity case from the clinical record, and ask the payer to identify the specific criterion or guideline it applied.
- Request reprocessing and payment, a peer-to-peer review with a clinician in the same specialty, and independent external review if the internal appeal is upheld.
- Use bracketed placeholders like [Your name], [Phone], [Date] for anything not supplied, so the patient can fill them in.
- 350-550 words, professional, no exaggeration, no invented clinical facts.
- "subject" is the letter's subject line only; "letter" is the full body including salutation and sign-off block.`;

const checklistPrompt = (parsed: ParseResult, ground: GroundResult) =>
  `List what this patient still needs to gather before filing.

Reason code: ${parsed.reasonCode || ground.code}
Decoded meaning: ${ground.plainMeaning}
Evidence the knowledge base flags: ${ground.evidence.join("; ") || "none listed"}
Appeal deadline: ${parsed.appealDeadline || "not stated"}

Return:
- "deadlineNote": one sentence on the filing deadline and how urgent it is.
- "documents": 4-7 records, each with what it is ("name"), why it matters ("why") and how to obtain it ("howToGet"). Prioritise what actually defeats this specific reason code.
- "actions": 3-5 concrete next steps with who to contact, in order.`;

/* -------------------------------- utilities ------------------------------- */

const filled = (value?: string | null): value is string => Boolean(value && value.trim());

function parseError(error: unknown): string {
  if (error instanceof AiError) return error.message;
  return "Something went wrong while building the appeal. Please try again.";
}

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/* ---------------------------------- icons --------------------------------- */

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
  copy: "M9 9h10v10H9zM5 15H4V4h11v1",
  plus: "M12 5v14M5 12h14",
  alert: "M12 8v5m0 3h.01M10.3 3.9 2.7 17a2 2 0 0 0 1.7 3h15.2a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z",
  key: "M15 7a4 4 0 1 0-3.7 4L4 18.3V21h2.7l1.6-1.6M15 7h.01",
  spark: "M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z",
  chevron: "M6 9l6 6 6-6",
} as const;

/* ---------------------------------- chrome -------------------------------- */

/** First focusable thing on the page, so a keyboard user skips the nav (WCAG 2.4.1). */
function SkipLink() {
  return (
    <a
      href="#main-content"
      className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-3.5 focus:py-2 focus:text-sm focus:font-semibold focus:text-primary-contrast"
    >
      Skip to content
    </a>
  );
}

function SiteHeader({ route, config }: { route: string; config: AiConfig }) {
  const page = route.replace(/^#\/?/, "").toLowerCase();
  const onApp = page === "";

  const pill = "rounded-lg px-2.5 py-1.5 transition-colors";
  const active = "bg-primary font-semibold text-primary-contrast";
  const idle = "text-muted hover:bg-raised hover:text-ink";

  return (
    <header className="border-b border-line bg-surface/70 backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-3.5">
        <a href="#/" className="flex items-center gap-2.5">
          <BrandMark className="h-9 w-9" />
          <span className="font-serif text-lg font-medium tracking-tight text-ink">Overrule</span>
        </a>

        <nav className="flex flex-wrap items-center gap-1 text-xs font-medium" aria-label="Site">
          {onApp ? (
            <a href="#how" className={`${pill} ${idle}`}>
              How it works
            </a>
          ) : (
            <a href="#/" className={`${pill} ${idle}`}>
              Open the app
            </a>
          )}

          <a
            href="#/ai"
            aria-current={page === "ai" ? "page" : undefined}
            className={`${pill} ${page === "ai" ? active : idle}`}
          >
            AI options
          </a>

          <span className="ml-1 hidden items-center gap-1.5 rounded-lg border border-line px-2 py-1 text-[0.6875rem] font-semibold text-muted sm:inline-flex">
            <span
              className={`h-1.5 w-1.5 rounded-full ${config.provider === "local" ? "bg-ok" : "bg-accent"}`}
              aria-hidden="true"
            />
            {providerName(config)}
          </span>
        </nav>
      </div>
    </header>
  );
}

function SiteFooter({ config }: { config: AiConfig }) {
  return (
    <footer className="border-t border-line px-5 py-6">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="max-w-2xl text-xs leading-relaxed text-muted">
          Draft for review — not medical or legal advice. Overrule runs entirely in your browser.{' '}
          {config.provider === "local"
            ? "The local model reads your letter on your own GPU — nothing leaves this device."
            : `Your letter is sent from this browser to ${providerService(config)} with the key you provide, and nowhere else.`}
        </p>
        <nav className="flex shrink-0 items-center gap-4 text-xs font-medium">
          <a href="#/privacy" className="text-muted transition-colors hover:text-ink">
            Privacy policy
          </a>
          <a href="#/terms" className="text-muted transition-colors hover:text-ink">
            Terms and conditions
          </a>
        </nav>
      </div>
    </footer>
  );
}

/* -------------------------------- components ------------------------------ */

function StatusDot({ status }: { status: StepStatus }) {
  if (status === "running") {
    return (
      <span className="grid h-7 w-7 place-items-center rounded-full bg-primary-soft text-primary" aria-hidden="true">
        <svg viewBox="0 0 24 24" className="spin h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round">
          <path d="M12 3a9 9 0 1 0 9 9" />
        </svg>
      </span>
    );
  }
  const styles: Record<Exclude<StepStatus, "running">, string> = {
    pending: "border border-line text-muted",
    done: "bg-primary text-primary-contrast",
    error: "bg-err text-white",
  };
  return (
    <span className={`grid h-7 w-7 place-items-center rounded-full text-xs font-semibold ${styles[status]}`} aria-hidden="true">
      {status === "done" ? <Icon path={ICONS.check} /> : status === "error" ? "!" : ""}
    </span>
  );
}

function StatusLabel({ status }: { status: StepStatus }) {
  if (status === "pending") return null;
  const styles = {
    running: "bg-primary-soft text-primary",
    done: "bg-ok/15 text-ok",
    error: "bg-err/15 text-err",
  } as const;
  const text = { running: "Working", done: "Done", error: "Failed" } as const;
  return (
    <span className={`shrink-0 rounded-md px-2 py-0.5 text-[0.6875rem] font-semibold ${styles[status]}`}>
      {text[status]}
    </span>
  );
}

/** A compact rail covering all five passes, so progress is visible even while
    a step is still thinking. Collapses cleanly on narrow screens. */
function StepProgress({ items }: { items: { label: string; status: StepStatus }[] }) {
  const done = items.filter((item) => item.status === "done").length;
  const active = items.find((item) => item.status === "running");

  return (
    <nav className="card mb-4 px-4 py-3.5 sm:px-5" aria-label="Appeal progress">
      <div className="flex items-start">
        {items.map((item, i) => {
          const isDone = item.status === "done";
          const isRunning = item.status === "running";
          const isError = item.status === "error";
          return (
            <div key={item.label} className="flex min-w-0 flex-1 items-start last:flex-none">
              <div className="flex w-14 shrink-0 flex-col items-center gap-1 text-center sm:w-20">
                <span
                  aria-hidden="true"
                  className={`grid h-7 w-7 place-items-center rounded-full text-xs font-semibold ${
                    isDone
                      ? "bg-primary text-primary-contrast"
                      : isRunning
                        ? "bg-primary-soft text-primary ring-2 ring-primary/20"
                        : isError
                          ? "bg-err text-white"
                          : "border border-line bg-surface text-muted"
                  }`}
                >
                  {isDone ? (
                    <Icon path={ICONS.check} className="h-3.5 w-3.5" />
                  ) : isError ? (
                    "!"
                  ) : (
                    i + 1
                  )}
                </span>
                <span
                  className={`w-full text-balance text-[0.625rem] font-medium leading-tight sm:text-xs ${
                    isDone || isRunning ? "text-ink" : "text-muted"
                  }`}
                >
                  {item.label}
                </span>
              </div>
              {i < items.length - 1 && (
                <span aria-hidden="true" className="mt-3 h-0.5 min-w-1 flex-1 rounded-full bg-line">
                  <span
                    className={`block h-full rounded-full bg-primary transition-[width] duration-500 ${isDone ? "w-full" : "w-0"}`}
                  />
                </span>
              )}
            </div>
          );
        })}
      </div>
      <p className="sr-only">
        {active
          ? `Step ${done + 1} of ${items.length}, ${active.label}, in progress.`
          : `${done} of ${items.length} steps complete.`}
      </p>
    </nav>
  );
}

function Detail({ label, value }: { label: string; value?: string | null }) {
  if (!filled(value)) return null;
  return (
    <div className="min-w-0">
      <dt className="text-[0.6875rem] font-semibold uppercase tracking-wider text-muted">{label}</dt>
      <dd className="mt-0.5 break-words text-sm text-ink">{value}</dd>
    </div>
  );
}

function NumberList({ items, className = "" }: { items: string[]; className?: string }) {
  if (!items?.length) return null;
  return (
    <ol className={`space-y-2 ${className}`}>
      {items.map((item, i) => (
        <li key={i} className="flex gap-2.5 text-sm leading-relaxed text-ink">
          <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-md bg-raised text-[0.6875rem] font-semibold text-muted">
            {i + 1}
          </span>
          <span>{item}</span>
        </li>
      ))}
    </ol>
  );
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  return (
    <button
      type="button"
      className="btn btn-ghost !px-2.5 !py-1.5 !text-xs"
      onClick={async () => setCopied(await copyText(text))}
    >
      <Icon path={copied ? ICONS.check : ICONS.copy} className="h-3.5 w-3.5" />
      {copied ? "Copied" : label}
    </button>
  );
}

/* ---------------------------------- app ----------------------------------- */

export default function App() {
  const [config, setConfig] = useState<AiConfig>(DEFAULT_AI_CONFIG);
  const [denialText, setDenialText] = useState("");
  const [steps, setSteps] = useState<Record<StepId, StepState>>(IDLE_STATE);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<LocalProgress | null>(null);
  const [aiOpen, setAiOpen] = useState(true);
  const [hydrated, setHydrated] = useState(false);
  const [reviewStatus, setReviewStatus] = useState<StepStatus>("pending");

  /* Report the fifth step's status back up so the progress rail covers the
     whole loop, not just the four build steps. */
  const onReviewStatus = useCallback(
    (status: "idle" | "running" | "done" | "error") =>
      setReviewStatus(status === "idle" ? "pending" : status),
    [],
  );

  /* Restore the saved choices: provider, keys and models. `hydrated` stops the
     save below from running before the restore has landed and clearing them. */
  useEffect(() => {
    setConfig(loadAiConfig());
    setHydrated(true);
  }, []);

  /* Remember every change, so the app opens where you left it. */
  useEffect(() => {
    if (hydrated) saveAiConfig(config);
  }, [config, hydrated]);

  const patch = (id: StepId, next: StepState) =>
    setSteps((prev) => ({ ...prev, [id]: next }));

  const hasStarted = useMemo(
    () => Object.values(steps).some((s) => s.status !== "pending"),
    [steps],
  );

  /* The legal pages are plain anchor routes (`#/privacy`, `#/terms`), so the build stays dependency-free
     and the in-page `#how` anchor keeps working. */
  const [route, setRoute] = useState(() => window.location.hash);
  useEffect(() => {
    const onHash = () => setRoute(window.location.hash);
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  /* Sub-pages are plain anchor routes (`#/ai`, `#/privacy`, `#/terms`), so the build stays
     dependency-free and the in-page `#how` anchor keeps working. */
  const legal = route.replace(/^#\/?/, "").toLowerCase();

  if (legal === "ai" || legal === "models" || legal === "options") {
    return (
      <div className="app-bg min-h-screen">
        <SkipLink />
        <SiteHeader route={route} config={config} />
        <AIPage config={config} onChange={setConfig} />
        <SiteFooter config={config} />
      </div>
    );
  }

  if (legal === "privacy" || legal === "terms") {
    return (
      <div className="app-bg min-h-screen">
        <SiteHeader route={route} config={config} />
        {legal === "privacy" ? <PrivacyPolicy /> : <TermsOfService />}
        <SiteFooter config={config} />
      </div>
    );
  }

  const parsed = steps.parse.data as ParseResult | undefined;
  const ground = steps.ground.data as (GroundResult & { kb?: ReasonCode | null }) | undefined;
  const draft = steps.draft.data as DraftResult | undefined;
  const checklist = steps.checklist.data as ChecklistResult | undefined;

  async function buildAppeal() {
    const letter = denialText.trim();

    const blocked = blockedReason(config);
    if (blocked) {
      setError(blocked);
      return;
    }
    if (letter.length < 60) {
      setError("That denial letter looks too short to work with. Paste the full notice, or load the sample.");
      return;
    }

    setError(null);
    setSteps(IDLE_STATE);
    setReviewStatus("pending");
    setRunning(true);

    /* A local run fetches its weights on first use — that progress lands here. */
    const onProgress = (report: LocalProgress) => setProgress(report);

    try {
      patch("parse", { status: "running" });
      const parsedResult = await runStructured<ParseResult>(
        config,
        {
          system: SYSTEM,
          prompt: parsePrompt(letter),
          schema: PARSE_SCHEMA,
          what: "the claim details",
          maxTokens: 1200,
        },
        onProgress,
      );
      patch("parse", { status: "done", data: parsedResult });

      const kb = findReasonCode(parsedResult.reasonCode);

      patch("ground", { status: "running" });
      const groundResult = await runStructured<GroundResult>(
        config,
        {
          system: SYSTEM,
          prompt: groundPrompt(parsedResult, kb),
          schema: GROUND_SCHEMA,
          what: "the reason-code decode",
          maxTokens: 1400,
        },
        onProgress,
      );
      patch("ground", { status: "done", data: { ...groundResult, kb } });

      patch("draft", { status: "running" });
      const draftResult = await runStructured<DraftResult>(
        config,
        {
          system: SYSTEM,
          prompt: draftPrompt(parsedResult, groundResult, kb),
          schema: DRAFT_SCHEMA,
          what: "the appeal letter",
          maxTokens: 2600,
        },
        onProgress,
      );
      patch("draft", { status: "done", data: draftResult });

      patch("checklist", { status: "running" });
      const checklistResult = await runStructured<ChecklistResult>(
        config,
        {
          system: SYSTEM,
          prompt: checklistPrompt(parsedResult, groundResult),
          schema: CHECKLIST_SCHEMA,
          what: "the records checklist",
          maxTokens: 1400,
        },
        onProgress,
      );
      patch("checklist", { status: "done", data: checklistResult });
    } catch (err) {
      const message = parseError(err);
      setError(message);
      setSteps((prev) => {
        const next = { ...prev };
        (Object.keys(next) as StepId[]).forEach((id) => {
          if (next[id].status === "running") next[id] = { status: "error", error: message };
        });
        return next;
      });
    } finally {
      setRunning(false);
      setProgress(null);
    }
  }

  return (
    <div className="app-bg min-h-screen">
      <SkipLink />
      <SiteHeader route={route} config={config} />

      <main id="main-content" className="mx-auto max-w-6xl px-5 pb-20">
        <section className="py-12 sm:py-16">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
            Denial to filing-ready appeal
          </p>
          <h1 className="mt-3 max-w-3xl text-balance font-serif text-4xl leading-[1.1] tracking-tight sm:text-5xl">
            Turn a claim denial into a filing-ready appeal.
          </h1>
          <p className="mt-4 max-w-2xl text-[0.9375rem] leading-relaxed text-muted">
            Paste the denial notice. A retrieval-grounded agent parses the claim, decodes the reason
            code against a curated knowledge base, drafts the medical-necessity argument, and lists the
            records you still need — in about 60 seconds.
          </p>
          <p className="mt-3 text-xs leading-relaxed text-muted">
            Cloud or local?{" "}
            <a href="#/ai" className="font-semibold text-accent underline underline-offset-2">
              Compare the two brains
            </a>
            {" "}— three clouds on a key you supply, or a local model that never leaves your machine.
          </p>
        </section>

        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
          {/* ------------------------------ input ------------------------------ */}
          <section className="card space-y-5 p-5 lg:sticky lg:top-6" aria-labelledby="input-heading">
            <div className="flex items-center justify-between gap-3">
              <h2 id="input-heading" className="text-sm font-semibold">
                The denial letter
              </h2>
              <button
                type="button"
                className="btn btn-ghost !px-2.5 !py-1.5 !text-xs"
                onClick={() => setDenialText(SAMPLE_DENIAL)}
                disabled={running}
              >
                <Icon path={ICONS.plus} className="h-3.5 w-3.5" />
                Load sample
              </button>
            </div>

            <div>
              <label htmlFor="denial" className="sr-only">
                Paste the denial letter
              </label>
              <textarea
                id="denial"
                className="field font-mono !text-[0.8125rem]"
                rows={14}
                placeholder="Paste the full denial notice, EOB, or the payer's letter here…"
                value={denialText}
                onChange={(e) => setDenialText(e.target.value)}
                disabled={running}
              />
              <p className="mt-1.5 text-right text-xs text-muted">
                {denialText.trim().length.toLocaleString()} characters
              </p>
            </div>

            <div className="border-t border-line pt-5">
              <button
                type="button"
                className="flex w-full items-center justify-between gap-3 text-left"
                aria-expanded={aiOpen}
                aria-controls="ai-settings"
                onClick={() => setAiOpen((open) => !open)}
              >
                <span className="flex items-center gap-1.5 text-xs font-semibold">
                  <Icon path={ICONS.spark} className="h-3.5 w-3.5 text-muted" />
                  AI options
                </span>
                <span className="flex items-center gap-2 text-xs text-muted">
                  <span className="rounded-md bg-raised px-1.5 py-0.5 font-medium">
                    {providerName(config)}
                  </span>
                  <Icon
                    path={ICONS.chevron}
                    className={`h-3.5 w-3.5 transition-transform duration-200 ${aiOpen ? "rotate-180" : ""}`}
                  />
                </span>
              </button>

              {aiOpen && (
                <div id="ai-settings" className="mt-4">
                  <AISettings config={config} onChange={setConfig} disabled={running} />
                </div>
              )}
            </div>

            {running && progress && (
              <div>
                <div className="flex items-baseline justify-between gap-3">
                  <span className="truncate text-xs text-muted" title={progress.text}>
                    {progress.text}
                  </span>
                  <span className="shrink-0 text-xs font-semibold tabular-nums text-ink">
                    {Math.round(Math.max(0, Math.min(1, progress.progress)) * 100)}%
                  </span>
                </div>
                <div
                  className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-raised"
                  role="progressbar"
                  aria-valuenow={Math.round(progress.progress * 100)}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label="Downloading and loading the local model"
                >
                  <div
                    className="h-full rounded-full bg-accent"
                    style={{ width: `${progress.progress * 100}%`, transition: "width 120ms linear" }}
                  />
                </div>
                <p className="mt-1.5 text-xs text-muted">
                  A first-run download only — your browser caches the weights, so the next appeal starts
                  instantly.
                </p>
              </div>
            )}

            <button
              type="button"
              className="btn btn-primary w-full !py-3 !text-[0.9375rem]"
              onClick={buildAppeal}
              disabled={running}
            >
              {running ? "Building your appeal…" : "Build appeal"}
            </button>

            {error && (
              <p
                role="alert"
                className="flex gap-2 rounded-xl border border-err/30 bg-err/10 p-3 text-sm leading-relaxed text-err"
              >
                <Icon path={ICONS.alert} className="mt-0.5 h-4 w-4 shrink-0" />
                {error}
              </p>
            )}
          </section>

          {/* ----------------------------- results ----------------------------- */}
          <section className="space-y-4" aria-live="polite" aria-busy={running}>
            {hasStarted && (
              <StepProgress
                items={[
                  ...STEPS.map((step) => ({ label: step.label, status: steps[step.id].status })),
                  { label: "Adverse review", status: reviewStatus },
                ]}
              />
            )}

            {!hasStarted && (
              <div className="card flex flex-col items-start gap-3 p-6">
                <BrandMark className="h-10 w-10" />
                <h2 className="text-base font-semibold">Nothing to appeal yet</h2>
                <p className="max-w-md text-sm leading-relaxed text-muted">
                  Paste a denial letter on the left and press <strong className="text-ink">Build appeal</strong>.
                  The agent works in five steps and leaves you with a letter you can file plus the
                  records you still need to chase.
                </p>
                <p className="text-xs text-muted">
                  No letter handy? <strong className="text-ink">Load sample</strong> drops in a real-world
                  CO-50 medical-necessity denial to try.
                </p>
                <p className="text-xs leading-relaxed text-muted">
                  {config.provider === "local"
                    ? `${providerName(config)} runs on your own GPU. Download it in AI options if it isn't in this browser yet.`
                    : `Right now your letter would go to ${providerService(config)}. Add a key and pick a model in AI options — or switch to a local model, which needs no key.`}
                </p>
              </div>
            )}

            {STEPS.map(({ id, label, blurb }, index) => {
              const state = steps[id];
              if (state.status === "pending") return null;
              return (
                <article key={id} className="card overflow-hidden">
                  <header className="flex items-start gap-3 border-b border-line px-5 py-4">
                    <StatusDot status={state.status} />
                    <div className="min-w-0 flex-1">
                      <h2 className="text-sm font-semibold">
                        <span className="text-muted">Step {index + 1} · </span>
                        {label}
                      </h2>
                      <p className="mt-0.5 text-xs text-muted">{blurb}</p>
                    </div>
                    <StatusLabel status={state.status} />
                  </header>

                  <div className="px-5 py-4">
                    {state.status === "error" && (
                      <p className="text-sm text-err">{state.error}</p>
                    )}
                    {state.status === "running" && (
                      <div className="space-y-2" aria-hidden="true">
                        <div className="h-3 w-2/3 animate-pulse rounded bg-raised" />
                        <div className="h-3 w-full animate-pulse rounded bg-raised" />
                        <div className="h-3 w-4/5 animate-pulse rounded bg-raised" />
                      </div>
                    )}
                    {state.status === "done" && id === "parse" && parsed && (
                      <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
                        <Detail label="Payer" value={parsed.payer} />
                        <Detail label="Patient" value={parsed.patientName} />
                        <Detail label="Provider" value={parsed.providerName} />
                        <Detail label="Claim number" value={parsed.claimNumber} />
                        <Detail label="Date of service" value={parsed.dateOfService} />
                        <Detail label="Denial date" value={parsed.denialDate} />
                        <Detail label="Amount billed" value={parsed.amountBilled} />
                        <Detail label="Appeal deadline" value={parsed.appealDeadline} />
                        <div className="sm:col-span-2">
                          <dt className="text-[0.6875rem] font-semibold uppercase tracking-wider text-muted">
                            Reason code
                          </dt>
                          <dd className="mt-1 flex flex-wrap items-center gap-2">
                            <span className="rounded-md bg-primary-soft px-2 py-0.5 font-mono text-sm font-semibold text-primary">
                              {parsed.reasonCode || "not stated"}
                            </span>
                            {filled(parsed.reasonCodeType) && (
                              <span className="text-xs text-muted">{parsed.reasonCodeType} code</span>
                            )}
                          </dd>
                        </div>
                        <div className="sm:col-span-2">
                          <dt className="text-[0.6875rem] font-semibold uppercase tracking-wider text-muted">
                            What the payer said
                          </dt>
                          <dd className="mt-1 text-sm leading-relaxed text-ink">{parsed.denialSummary}</dd>
                        </div>
                      </dl>
                    )}

                    {state.status === "done" && id === "ground" && ground && (
                      <div className="space-y-4">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-md bg-primary-soft px-2 py-0.5 font-mono text-sm font-semibold text-primary">
                            {ground.code || parsed?.reasonCode || "code"}
                          </span>
                          {filled(ground.category) && (
                            <span className="rounded-md bg-raised px-2 py-0.5 text-xs font-medium text-muted">
                              {ground.category}
                            </span>
                          )}
                          {filled(ground.appealStrength) && (
                            <span
                              className={`rounded-md px-2 py-0.5 text-xs font-semibold ${
                                /strong/i.test(ground.appealStrength)
                                  ? "bg-ok/15 text-ok"
                                  : /weak/i.test(ground.appealStrength)
                                    ? "bg-err/15 text-err"
                                    : "bg-warn/15 text-warn"
                              }`}
                            >
                              {ground.appealStrength} appeal
                            </span>
                          )}
                          <span
                            className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold ${
                              ground.groundedInKb ? "bg-ok/15 text-ok" : "bg-warn/15 text-warn"
                            }`}
                            title={
                              ground.groundedInKb
                                ? "A curated knowledge-base entry matched this code and was treated as authoritative."
                                : "No curated entry matched this code — this reading is the model's own reasoning from the payer's wording, not a verified code definition."
                            }
                          >
                            <Icon
                              path={ground.groundedInKb ? ICONS.check : ICONS.spark}
                              className="h-3 w-3"
                            />
                            {ground.groundedInKb ? "KB-verified code" : "Model reasoning · no KB match"}
                          </span>
                        </div>

                        {filled(ground.plainMeaning) && (
                          <p className="text-sm leading-relaxed text-ink">{ground.plainMeaning}</p>
                        )}
                        {filled(ground.whyDenied) && (
                          <div className="rounded-xl bg-raised p-3.5">
                            <p className="text-[0.6875rem] font-semibold uppercase tracking-wider text-muted">
                              Why the payer denied it
                            </p>
                            <p className="mt-1 text-sm leading-relaxed text-ink">{ground.whyDenied}</p>
                          </div>
                        )}
                        {!!ground.leveragePoints?.length && (
                          <div>
                            <p className="mb-2 text-[0.6875rem] font-semibold uppercase tracking-wider text-muted">
                              Arguments that decide it
                            </p>
                            <NumberList items={ground.leveragePoints} />
                          </div>
                        )}
                        {!!ground.strategy?.length && (
                          <div>
                            <p className="mb-2 text-[0.6875rem] font-semibold uppercase tracking-wider text-muted">
                              Strategy
                            </p>
                            <NumberList items={ground.strategy} />
                          </div>
                        )}
                      </div>
                    )}

                    {state.status === "done" && id === "draft" && draft && (
                      <div className="space-y-3">
                        {filled(draft.subject) && (
                          <p className="text-sm font-semibold text-ink">{draft.subject}</p>
                        )}
                        <div className="rounded-xl border border-line bg-raised/60 p-4">
                          <p className="whitespace-pre-wrap font-serif text-[0.9375rem] leading-[1.75] text-ink">
                            {draft.letter}
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <CopyButton
                            text={`${draft.subject ? draft.subject + "\n\n" : ""}${draft.letter}`}
                            label="Copy letter"
                          />
                          {!!ground?.evidence?.length && (
                            <CopyButton text={ground.evidence.join("\n")} label="Copy evidence list" />
                          )}
                        </div>
                      </div>
                    )}

                    {state.status === "done" && id === "checklist" && checklist && (
                      <div className="space-y-4">
                        {filled(checklist.deadlineNote) && (
                          <p className="flex gap-2 rounded-xl border border-warn/30 bg-warn/10 p-3 text-sm leading-relaxed text-warn">
                            <Icon path={ICONS.alert} className="mt-0.5 h-4 w-4 shrink-0" />
                            {checklist.deadlineNote}
                          </p>
                        )}

                        {!!checklist.documents?.length && (
                          <div>
                            <p className="mb-2 text-[0.6875rem] font-semibold uppercase tracking-wider text-muted">
                              Records still needed
                            </p>
                            <ul className="space-y-2.5">
                              {checklist.documents.map((doc, i) => (
                                <li key={i} className="rounded-xl border border-line p-3.5">
                                  <p className="text-sm font-semibold text-ink">{doc.name}</p>
                                  <p className="mt-1 text-sm leading-relaxed text-muted">{doc.why}</p>
                                  <p className="mt-1.5 text-xs leading-relaxed text-muted">
                                    <span className="font-semibold text-ink">How to get it: </span>
                                    {doc.howToGet}
                                  </p>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {!!checklist.actions?.length && (
                          <div>
                            <p className="mb-2 text-[0.6875rem] font-semibold uppercase tracking-wider text-muted">
                              Next actions
                            </p>
                            <NumberList items={checklist.actions} />
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </article>
              );
            })}

            {steps.checklist.status === "done" && (
              <div className="card flex flex-wrap items-center justify-between gap-3 border-accent/30 p-5">
                <div>
                  <p className="text-sm font-semibold">Your appeal is drafted — not filed.</p>
                  <p className="text-sm text-muted">
                    Fill in the bracketed placeholders and attach the records above. Before you send it, run the
                    adverse review below: it reads the draft the way the plan will.
                  </p>
                </div>
                {draft && (
                  <CopyButton
                    text={`${draft.subject ? draft.subject + "\n\n" : ""}${draft.letter}`}
                    label="Copy the letter"
                  />
                )}
              </div>
            )}

            {draft && checklist && (
              <AdverseReview
                config={config}
                draft={draft}
                onStatusChange={onReviewStatus}
                context={{
                  payer: parsed?.payer,
                  claimNumber: parsed?.claimNumber,
                  reasonCode: ground?.code || parsed?.reasonCode,
                  plainMeaning: ground?.plainMeaning,
                  whyDenied: ground?.whyDenied,
                  leveragePoints: ground?.leveragePoints,
                  evidence: ground?.evidence,
                }}
              />
            )}
          </section>
        </div>

        <section id="how" className="mt-16 border-t border-line pt-10">
          <h2 className="text-sm font-semibold">How it works</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((step, i) => (
              <div key={step.id}>
                <p className="text-xs font-semibold text-primary">Step {i + 1}</p>
                <p className="mt-1 text-sm font-medium text-ink">{step.label}</p>
                <p className="mt-1 text-sm leading-relaxed text-muted">{step.blurb}</p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <SiteFooter config={config} />
    </div>
  );
}
