import { useEffect, useState } from "react";
import { blockedReason, providerName, runStructured, type AiConfig } from "../lib/ai";
import { describeAiFailure } from "../lib/errors";

/* ---------------------------------------------------------------------------
   Adverse Reviewer — the fourth wall. The four-step loop argues for the
   patient; this step reads the finished draft as the plan's own appeals
   reviewer, with instructions to withhold it. It returns a verdict, a
   strength score, and the findings that have to be fixed before filing.
--------------------------------------------------------------------------- */

/* --------------------------------- types ---------------------------------- */

interface DraftLike {
  subject: string;
  letter: string;
}

export interface ReviewContext {
  payer?: string;
  claimNumber?: string;
  reasonCode?: string;
  plainMeaning?: string;
  whyDenied?: string;
  leveragePoints?: string[];
  evidence?: string[];
}

type Severity = "fatal" | "material" | "minor";

interface Finding {
  severity: Severity;
  quote: string;
  objection: string;
  criterion: string;
  fix: string;
}

interface ReviewResult {
  verdict: string;
  strength: number;
  headline: string;
  rationale: string;
  findings: Finding[];
  demands: string[];
}

interface RevisionResult {
  subject: string;
  letter: string;
  changes: string[];
}

type Status = "idle" | "running" | "done" | "error";

/* -------------------------------- schemas --------------------------------- */

const str = { type: "STRING" as const };

const REVIEW_SCHEMA = {
  type: "OBJECT",
  properties: {
    verdict: { type: "STRING", description: "One of: uphold, partial, overturn" },
    strength: { type: "INTEGER", description: "0-100. How well the draft survives hostile review; higher is stronger." },
    headline: str,
    rationale: str,
    findings: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          severity: { type: "STRING", description: "One of: fatal, material, minor" },
          quote: str,
          objection: str,
          criterion: str,
          fix: str,
        },
        required: ["severity", "quote", "objection", "criterion", "fix"],
      },
    },
    demands: { type: "ARRAY", items: str },
  },
  required: ["verdict", "strength", "headline", "rationale", "findings", "demands"],
};

const REVISION_SCHEMA = {
  type: "OBJECT",
  properties: { subject: str, letter: str, changes: { type: "ARRAY", items: str } },
  required: ["subject", "letter", "changes"],
};

/* -------------------------------- prompts --------------------------------- */

const REVIEWER_SYSTEM = `You are the appeals reviewer employed by the health plan that issued this denial. You are not on the patient's side.

Your job is to find every defensible reason to uphold the denial as written, and to name the exact criterion, plan term or standard claims rule you would lean on. You are rigorous and specific, never cruel and never vague. You do not invent clinical facts, plan terms, dates or codes.

Rules:
- Judge only what is in front of you: the draft letter, the claim context and the decoded denial. Do not invent facts to strengthen either side.
- "quote" must be copied verbatim from the draft letter. If the problem is something the letter fails to say, use "[omission]" as the quote and identify the gap in the objection.
- severity: "fatal" means it justifies upholding the denial on its own; "material" means it would win a records request, a delay or a partial denial; "minor" means it is polish that weakens credibility.
- "strength" is how well the draft survives you, from 0 (I uphold without hesitation) to 100 (I have no defensible basis to uphold).
- "verdict" is what you would do with this draft as written: uphold, partial, or overturn.
- demands are what you would require before reconsidering, phrased as the plan would phrase it.`;

const reviewPrompt = (context: ReviewContext, draft: DraftLike) => `Review this appeal as the plan's appeals reviewer.

CLAIM CONTEXT
Payer: ${context.payer || "unknown"}
Claim number: ${context.claimNumber || "not stated"}
Reason code appealed: ${context.reasonCode || "not stated"}
What the denial means: ${context.plainMeaning || "not provided"}
Why the plan says it denied: ${context.whyDenied || "not provided"}
Evidence the appeal intends to rely on: ${context.evidence?.join("; ") || "none listed"}

DRAFT APPEAL LETTER UNDER REVIEW
Subject: ${draft.subject || "(no subject line)"}
"""
${draft.letter}
"""

Return:
- "verdict": uphold, partial or overturn — your decision on this draft as written
- "strength": 0-100
- "headline": one sentence, your decision in plain language
- "rationale": 3-5 sentences explaining the decision, written in the plan's voice
- "findings": every objection worth raising, most serious first. Each needs severity, the verbatim quote, your objection, the criterion you lean on, and the fix that would remove it
- "demands": what you require before you would reconsider`;

const revisionPrompt = (
  context: ReviewContext,
  draft: DraftLike,
  review: ReviewResult,
) => `Rewrite this appeal letter so that it answers every objection the plan's reviewer raised.

CLAIM CONTEXT
Payer: ${context.payer || "the plan"}
Claim number: ${context.claimNumber || "[Claim number]"}
Reason code: ${context.reasonCode || "[Code]"}
Decoded denial: ${context.plainMeaning || "not provided"}
Strongest arguments available: ${context.leveragePoints?.join(" | ") || "not provided"}
Evidence available: ${context.evidence?.join("; ") || "none listed"}

REVIEWER'S DECISION: ${review.verdict} — ${review.headline}

OBJECTIONS TO ANSWER
${review.findings
  .map(
    (f, i) =>
      `${i + 1}. [${f.severity}] ${f.objection}\n   Criterion the reviewer leans on: ${f.criterion}\n   Required fix: ${f.fix}`,
  )
  .join("\n")}

PAYER'S STATED REQUIREMENTS BEFORE RECONSIDERATION
${review.demands.map((d) => `- ${d}`).join("\n") || "- none stated"}

THE DRAFT THAT WAS REVIEWED
"""
${draft.letter}
"""

Write the revised letter:
- Keep the claim identifiers at the top so the appeal matches the file.
- Answer the objections in order, inside the argument — do not include a heading that quotes the reviewer.
- Where an objection is about a missing element, add the element: name the criterion you are asking the plan to identify, state the clinical rationale, and tie each record to the point it proves.
- Keep the requests for reprocessing and payment, peer-to-peer review with a same-specialty clinician, and independent external review.
- Keep bracketed placeholders such as [Your name], [Phone], [Date] for anything not supplied.
- 350-600 words, professional, factual, no invented clinical facts.
- "changes" is 3-6 short notes on what you changed and why, written to the patient.
- "subject" is the letter's subject line; "letter" is the full body including salutation and sign-off.`;

/* --------------------------------- icons ---------------------------------- */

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
  review: "M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6-10-6-10-6zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z",
  alert: "M12 8v5m0 3h.01M10.3 3.9 2.7 17a2 2 0 0 0 1.7 3h15.2a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z",
  check: "M20 6 9 17l-5-5",
  copy: "M9 9h10v10H9zM5 15H4V4h11v1",
  retry: "M21 12a9 9 0 1 1-3-6.7M21 4v5h-5",
  shield: "M12 3l7 3v6c0 4.4-3 7.6-7 9-4-1.4-7-4.6-7-9V6z",
} as const;

/* ------------------------------ small pieces ------------------------------ */

const SEVERITY: Record<Severity, { label: string; chip: string; rule: string }> = {
  fatal: { label: "fatal", chip: "bg-err/15 text-err", rule: "border-l-err" },
  material: { label: "material", chip: "bg-warn/15 text-warn", rule: "border-l-warn" },
  minor: { label: "minor", chip: "bg-raised text-muted", rule: "border-l-line" },
};

function verdictStyle(verdict: string) {
  if (/overturn/i.test(verdict)) return { text: "text-ok", label: "Overturned as drafted", color: "text-ok" };
  if (/partial/i.test(verdict)) return { text: "text-warn", label: "Partially upheld", color: "text-warn" };
  return { text: "text-err", label: "Upheld as drafted", color: "text-err" };
}

function strengthStyle(score: number) {
  if (score >= 70) return { bar: "bg-ok", text: "text-ok", note: "It would take work to refuse this." };
  if (score >= 40) return { bar: "bg-warn", text: "text-warn", note: "Refusable, but not comfortably." };
  return { bar: "bg-err", text: "text-err", note: "This gets refused as written." };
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
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
        } catch {
          setCopied(false);
        }
      }}
    >
      <Icon path={copied ? ICONS.check : ICONS.copy} className="h-3.5 w-3.5" />
      {copied ? "Copied" : label}
    </button>
  );
}

/* -------------------------------- component ------------------------------- */

interface AdverseReviewProps {
  config: AiConfig;
  context: ReviewContext;
  draft: DraftLike;
  /** Lets the parent show this pass on the shared five-step progress rail. */
  onStatusChange?: (status: Status) => void;
}

export function AdverseReview({ config, context, draft, onStatusChange }: AdverseReviewProps) {
  const [status, setStatus] = useState<Status>("idle");
  const [review, setReview] = useState<ReviewResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [revisionStatus, setRevisionStatus] = useState<Status>("idle");
  const [revision, setRevision] = useState<RevisionResult | null>(null);

  const running = status === "running" || revisionStatus === "running";

  useEffect(() => {
    onStatusChange?.(status);
  }, [status, onStatusChange]);

  async function runReview() {
    const blocked = blockedReason(config);
    if (blocked) {
      setError(blocked);
      setStatus("error");
      return;
    }
    setError(null);
    setRevision(null);
    setRevisionStatus("idle");
    setStatus("running");
    try {
      const result = await runStructured<ReviewResult>(config, {
        system: REVIEWER_SYSTEM,
        prompt: reviewPrompt(context, draft),
        schema: REVIEW_SCHEMA,
        what: "the adverse review",
        maxTokens: 2000,
      });
      setReview(result);
      setStatus("done");
    } catch (err) {
      setError(
        describeAiFailure(
          err,
          "The reviewer could not finish reading the draft. Try running the review again.",
        ),
      );
      setStatus("error");
    }
  }

  async function runRevision() {
    if (!review) return;
    setError(null);
    setRevisionStatus("running");
    try {
      const result = await runStructured<RevisionResult>(config, {
        system: REVIEWER_SYSTEM.replace(
          "You are the appeals reviewer employed by the health plan that issued this denial. You are not on the patient's side.",
          "You are Overrule, a health-insurance appeals agent for patients in the United States.",
        ),
        prompt: revisionPrompt(context, draft, review),
        schema: REVISION_SCHEMA,
        what: "the revised letter",
        maxTokens: 2400,
      });
      setRevision(result);
      setRevisionStatus("done");
    } catch (err) {
      setError(
        describeAiFailure(
          err,
          "The revision could not be completed. The reviewed draft is unchanged — try again.",
        ),
      );
      setRevisionStatus("error");
    }
  }

  const score = Math.max(0, Math.min(100, Math.round(review?.strength ?? 0)));
  const strength = strengthStyle(score);
  const verdict = review ? verdictStyle(review.verdict) : null;

  return (
    <article className="card animate-fade-up overflow-hidden" aria-labelledby="adverse-heading">
      <header className="flex flex-wrap items-start gap-3 border-b border-line bg-raised/70 px-5 py-4">
        <span
          className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-primary text-primary-contrast"
          aria-hidden="true"
        >
          <Icon path={ICONS.review} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="adverse-heading" className="text-sm font-semibold">
            <span className="text-muted">Step 5 · </span>
            Adverse review
          </h2>
          <p className="mt-0.5 text-xs text-muted">
            The plan's own reviewer, instructed to find every reason to uphold the denial
          </p>
        </div>
        {status === "done" && (
          <button type="button" className="btn btn-ghost !px-3 !py-1.5 !text-xs" onClick={runReview} disabled={running}>
            <Icon path={ICONS.retry} className="h-3.5 w-3.5" />
            Review again
          </button>
        )}
      </header>

      <div className="px-5 py-4" aria-live="polite" aria-busy={status === "running"}>
        {status === "idle" && (
          <div className="space-y-4">
            <p className="max-w-xl text-sm leading-relaxed text-muted">
              Your full appeal is above. Before you file it, hand it to the other side of the table: a
              reviewer who is paid to refuse you. It reads the draft as written, names the criterion it would
              lean on, scores how well the letter survives, and tells you exactly what has to change.
            </p>
            <button type="button" className="btn btn-primary" onClick={runReview} disabled={running}>
              <Icon path={ICONS.shield} />
              Run adverse review
            </button>
            <p className="text-xs text-muted">
              {config.provider === "local"
                ? "Runs on the local model in this browser — nothing leaves this device."
                : `Costs one call to ${providerName(config)}. Nothing is sent anywhere except the draft and the claim details you can see above.`}
            </p>
          </div>
        )}

        {status === "running" && (
          <div className="space-y-3" aria-hidden="true">
            <p className="text-sm text-muted">Reading the draft the way your claim was read…</p>
            <div className="h-3 w-1/3 animate-pulse rounded bg-raised" />
            <div className="h-3 w-full animate-pulse rounded bg-raised" />
            <div className="h-3 w-5/6 animate-pulse rounded bg-raised" />
          </div>
        )}

        {status === "error" && (
          <div role="alert" className="space-y-3">
            <p className="flex gap-2 rounded-xl border border-err/30 bg-err/10 p-3 text-sm leading-relaxed text-err">
              <Icon path={ICONS.alert} className="mt-0.5 h-4 w-4 shrink-0" />
              {error}
            </p>
            <button type="button" className="btn btn-ghost" onClick={runReview}>
              <Icon path={ICONS.retry} />
              Try the review again
            </button>
          </div>
        )}

        {status === "done" && review && verdict && (
          <div className="space-y-5">
            {/* decision */}
            <div className="rounded-xl border border-line bg-raised/50 p-4">
              <p className="text-[0.6875rem] font-semibold uppercase tracking-wider text-muted">
                The plan's decision on this draft
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-4">
                {verdict && (
                  <span
                    className={`stamp animate-stamp inline-block shrink-0 px-3 py-1.5 text-xs font-bold uppercase ${verdict.color}`}
                  >
                    {verdict.label}
                  </span>
                )}
                <div className="min-w-[12rem] flex-1">
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="text-[0.6875rem] font-semibold uppercase tracking-wider text-muted">
                      Survives hostile review
                    </p>
                    <p className={`text-sm font-semibold tabular-nums ${strength.text}`}>{score}/100</p>
                  </div>
                  <div
                    className="mt-2 h-2 overflow-hidden rounded-full bg-raised"
                    role="progressbar"
                    aria-valuenow={score}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuetext={`${score} out of 100. ${strength.note}`}
                    aria-label="How well the draft survives hostile review, out of 100"
                  >
                    <div
                      className={`h-full origin-left animate-meter rounded-full ${strength.bar}`}
                      style={{ width: `${score}%` }}
                    />
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                    <p className="text-xs text-muted">{strength.note}</p>
                    <p className="text-[0.625rem] uppercase tracking-wide text-muted">
                      0 · refused — 100 · unrefusable
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div>
              <p className="font-serif text-lg leading-snug tracking-tight text-ink">{review.headline}</p>
              <p className="mt-2 text-sm leading-relaxed text-muted">{review.rationale}</p>
            </div>

            {/* findings */}
            {!!review.findings?.length && (
              <div>
                <p className="mb-2.5 text-[0.6875rem] font-semibold uppercase tracking-wider text-muted">
                  {review.findings.length} objection{review.findings.length === 1 ? "" : "s"} to answer
                </p>
                <ul className="space-y-3">
                  {review.findings.map((finding, i) => {
                    const severity = SEVERITY[finding.severity] ?? SEVERITY.minor;
                    return (
                      <li
                        key={i}
                        className={`rounded-xl border border-line border-l-4 bg-surface p-3.5 ${severity.rule}`}
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded-md px-2 py-0.5 text-[0.6875rem] font-bold uppercase tracking-wide ${severity.chip}`}
                          >
                            {severity.label}
                          </span>
                          {finding.criterion && (
                            <span className="text-xs text-muted">{finding.criterion}</span>
                          )}
                        </div>

                        {finding.quote && (
                          <blockquote className="mt-2.5 border-l-2 border-line pl-3 font-serif text-sm italic leading-relaxed text-muted">
                            {finding.quote}
                          </blockquote>
                        )}

                        <p className="mt-2.5 text-sm leading-relaxed text-ink">{finding.objection}</p>

                        <p className="mt-2 rounded-lg bg-accent-soft px-3 py-2 text-sm leading-relaxed text-ink">
                          <span className="text-[0.6875rem] font-semibold uppercase tracking-wider text-accent">
                            What has to change ·{" "}
                          </span>
                          {finding.fix}
                        </p>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            {!!review.demands?.length && (
              <div className="rounded-xl bg-raised p-3.5">
                <p className="text-[0.6875rem] font-semibold uppercase tracking-wider text-muted">
                  What the plan will demand before it reconsiders
                </p>
                <ul className="mt-2 space-y-1.5">
                  {review.demands.map((demand, i) => (
                    <li key={i} className="flex gap-2 text-sm leading-relaxed text-ink">
                      <span aria-hidden="true" className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                      {demand}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/uphold/i.test(review.verdict) && (
              <p className="text-sm leading-relaxed text-muted">
                Read plainly: as written, this draft does not win. That is the useful part — every fix below is
                in the letter's control, and the strongest arguments above already point at them.
              </p>
            )}

            {/* revision */}
            <div className="border-t border-line pt-4">
              {revisionStatus !== "done" && (
                <div className="space-y-3">
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={runRevision}
                    disabled={running}
                  >
                    {revisionStatus === "running" ? "Rewriting the appeal…" : "Patch the letter with these fixes"}
                  </button>
                  {revisionStatus === "running" && (
                    <div className="space-y-2" aria-hidden="true">
                      <div className="h-3 w-full animate-pulse rounded bg-raised" />
                      <div className="h-3 w-4/5 animate-pulse rounded bg-raised" />
                    </div>
                  )}
                  {revisionStatus === "error" && (
                    <p role="alert" className="text-sm text-err">
                      {error}
                    </p>
                  )}
                </div>
              )}

              {revisionStatus === "done" && revision && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h3 className="text-sm font-semibold">Revised draft — reviewer's objections answered</h3>
                    <CopyButton
                      text={`${revision.subject ? revision.subject + "\n\n" : ""}${revision.letter}`}
                      label="Copy revised letter"
                    />
                  </div>

                  {revision.subject && (
                    <p className="text-sm font-semibold text-ink">{revision.subject}</p>
                  )}

                  <div className="rounded-xl border border-line bg-raised/60 p-4">
                    <p className="whitespace-pre-wrap font-serif text-[0.9375rem] leading-[1.75] text-ink">
                      {revision.letter}
                    </p>
                  </div>

                  {!!revision.changes?.length && (
                    <div>
                      <p className="mb-2 text-[0.6875rem] font-semibold uppercase tracking-wider text-muted">
                        What changed
                      </p>
                      <ul className="space-y-1.5">
                        {revision.changes.map((change, i) => (
                          <li key={i} className="flex gap-2 text-sm leading-relaxed text-muted">
                            <Icon path={ICONS.check} className="mt-0.5 h-4 w-4 shrink-0 text-ok" />
                            {change}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <p className="text-xs leading-relaxed text-muted">
                    This revision supersedes the draft above only in your hands — copy it, check every fact and
                    date against the plan's notice, then file.
                  </p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </article>
  );
}
