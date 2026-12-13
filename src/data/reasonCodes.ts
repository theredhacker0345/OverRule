// Curated denial reason-code knowledge base.
// This is the "retrieval" half of the retrieval-grounded agent: the parsed
// reason code is looked up here and the matched entry is injected into every
// downstream prompt so the model argues from a fixed source instead of memory.

export type Appealability = "often" | "sometimes" | "rarely";

export interface ReasonCode {
  code: string;
  type: "CO" | "PR";
  title: string;
  /** Plain-language meaning for a patient with no billing background. */
  plain: string;
  /** Why payers typically apply this code. */
  why: string;
  appealable: Appealability;
  strategy: string[];
  include: string[];
}

export const REASON_CODES: ReasonCode[] = [
  {
    code: "CO-16",
    type: "CO",
    title: "Claim lacks information or has a billing error",
    plain:
      "The payer says the claim is missing something or was filled in incorrectly, so they could not process it.",
    why:
      "Most often a missing diagnosis pointer, an NPI, a modifier, or a mismatched provider/patient field. This is a data problem, not a medical one.",
    appealable: "often",
    strategy: [
      "Identify the exact missing element the payer names, not a generic ‘missing information’.",
      "Re-submit the corrected claim and attach the records that supply the missing element.",
      "Ask the provider's billing office for the original 837 claim file and the payer's EDI rejection detail.",
    ],
    include: [
      "Corrected claim form (CMS-1500 or UB-04)",
      "Office notes or operative report supplying the missing detail",
      "Provider NPI and tax ID confirmation",
    ],
  },
  {
    code: "CO-11",
    type: "CO",
    title: "Diagnosis inconsistent with the procedure",
    plain:
      "The diagnosis on the claim does not match the procedure that was billed, in the payer's view.",
    why:
      "Either the wrong diagnosis code was linked, or the payer's edit table disagrees with the treating provider's coding.",
    appealable: "often",
    strategy: [
      "Have the provider re-confirm the diagnosis in writing against the documentation.",
      "Argue from the medical record: symptom, workup and result that justify the diagnosis.",
      "Cite the specific ICD-10 code and its description in the appeal so there is nothing to re-interpret.",
    ],
    include: [
      "Physician attestation linking the diagnosis to the service",
      "Progress notes from the date of service",
      "Lab or imaging results supporting the diagnosis",
    ],
  },
  {
    code: "CO-15",
    type: "CO",
    title: "Missing or incorrect prior-authorization number",
    plain: "The payer says the care was not authorized, or the authorization number is wrong.",
    why:
      "Auth obtained after the fact, under a different CPT, or for a different date range than billed.",
    appealable: "often",
    strategy: [
      "Produce the original authorization record with its reference number and date issued.",
      "If cover was emergent, argue the plan's own emergency-services exception to prior authorization.",
      "If no auth exists, ask for a retroactive authorization review and state the clinical urgency.",
    ],
    include: [
      "Authorization confirmation letter or portal screenshot with reference number",
      "Emergency department record, if the service was urgent or emergent",
      "Provider statement that the service could not be delayed",
    ],
  },
  {
    code: "CO-18",
    type: "CO",
    title: "Duplicate claim or service",
    plain: "The payer thinks this has already been paid. It usually has not.",
    why:
      "A resubmission after a corrected claim, two claims split across providers, or a same-day service billed in bundles.",
    appealable: "often",
    strategy: [
      "Show the two claims are distinct: different dates, providers, or laterality/modifier.",
      "If a corrected claim replaced the original, point the payer to the original claim number and its status.",
      "Reference the prior payment's EOB if a payment was in fact issued elsewhere.",
    ],
    include: [
      "Both claim numbers with dates of service",
      "EOB showing whether the earlier claim was paid, denied or voided",
      "Documentation distinguishing the two services",
    ],
  },
  {
    code: "CO-22",
    type: "CO",
    title: "Care may be covered by another payer",
    plain: "The payer believes another insurer is responsible for this bill.",
    why:
      "Coordination of benefits was not resolved — the plan does not have proof it is primary.",
    appealable: "often",
    strategy: [
      "Submit the primary payer's EOB so this payer can process as secondary.",
      "Confirm in writing which plan is primary for the date of service.",
      "If the plan is primary, supply the member's other-coverage disclosure and the effective dates.",
    ],
    include: [
      "Primary insurer's EOB or denial",
      "Coordination-of-benefits questionnaire",
      "Proof of coverage start and end dates for both plans",
    ],
  },
  {
    code: "CO-27",
    type: "CO",
    title: "Expenses incurred after coverage ended",
    plain: "The payer says you were not covered on the date of service.",
    why:
      "A terminated policy, a late premium, or a retroactive termination the member never received notice of.",
    appealable: "often",
    strategy: [
      "Produce the enrollment record, premium payment or COBRA election showing active cover.",
      "If coverage was cancelled for non-payment, ask whether the grace period under the plan or state law still applied.",
      "If you switched plans mid-treatment, argue continuation-of-care protections.",
    ],
    include: [
      "Insurance card or enrollment confirmation for the date of service",
      "Premium payment receipts",
      "Termination notice and its mailing date",
    ],
  },
  {
    code: "CO-29",
    type: "CO",
    title: "The time limit for filing has expired",
    plain: "The payer says the claim was submitted too late.",
    why:
      "Provider billing delay, or a primary payer's slow processing that pushed the secondary claim past its window.",
    appealable: "sometimes",
    strategy: [
      "Prove timely filing: clearinghouse acceptance report or the original submission date.",
      "If a primary payer's delay caused the lapse, cite prompt-pay statutes that hold the secondary harmless.",
      "Ask the provider's billing office for the exact submission date before you argue timing.",
    ],
    include: [
      "Clearinghouse 277CA acceptance report or submission log",
      "Primary payer's EOB with its processing date",
      "Signed proof of timely filing where the plan requires one",
    ],
  },
  {
    code: "CO-31",
    type: "CO",
    title: "Patient not identified as our insured",
    plain: "The payer cannot match this claim to a member on their rolls.",
    why:
      "A name change, transposed digits in the member ID, or the bill sent to a previous insurer.",
    appealable: "often",
    strategy: [
      "Supply the member ID exactly as printed on the card, plus date of birth and group number.",
      "If the plan changed administrators, note the prior carrier and the transfer date.",
      "Ask the payer to run a search by SSN or DOB rather than member ID.",
    ],
    include: [
      "Copy of both sides of the insurance card",
      "Photo ID showing the member's legal name",
      "Any plan-change or carrier-migration notice",
    ],
  },
  {
    code: "CO-45",
    type: "CO",
    title: "Charge exceeds the maximum allowable",
    plain:
      "The payer paid what its contract allows; the difference is written off by the provider, not billed to you.",
    why: "Standard fee-schedule or usual-and-customary reduction for in-network care.",
    appealable: "rarely",
    strategy: [
      "Check whether the provider is in-network. If so, this difference is a contractual write-off and should not be billed to you.",
      "If you are being balance-billed in-network, quote the plan's hold-harmless provision.",
      "If the provider is out-of-network, argue against the benchmark used and request the methodology.",
    ],
    include: [
      "Your EOB showing the allowed amount and the write-off",
      "The bill you actually received, if it exceeds the allowed amount",
      "Network status confirmation for the provider",
    ],
  },
  {
    code: "CO-50",
    type: "CO",
    title: "Not covered — not deemed a medical necessity",
    plain:
      "The payer is refusing to pay because it does not consider the care medically necessary, not because the service is excluded.",
    why:
      "The reviewer applied a guideline or criteria set without the full clinical picture, or used an internal criterion that differs from the standard of care.",
    appealable: "often",
    strategy: [
      "Request the specific criteria or guideline the reviewer applied, in writing — you are entitled to it.",
      "Rebutt the criteria point by point with the medical record rather than restating the diagnosis.",
      "Ask for a peer-to-peer review with a clinician in the same specialty, and request an independent external review if refused.",
      "Argue that an internal utilization guideline cannot override the treating physician's judgment without a clinical basis.",
    ],
    include: [
      "Letter of medical necessity from the treating physician",
      "The clinical notes the reviewer relied on, plus any they omitted",
      "Published guideline or specialty-society criteria supporting the service",
      "The plan's written medical-necessity definition and appeal rights",
    ],
  },
  {
    code: "CO-96",
    type: "CO",
    title: "Non-covered charge",
    plain: "The payer says this service is simply not part of your plan's benefits.",
    why:
      "A plan exclusion, a benefit maximum, or a service the payer says is not covered for your diagnosis.",
    appealable: "sometimes",
    strategy: [
      "Read the exclusion language the payer cites and check whether your situation actually falls inside it.",
      "Argue the primary purpose of the service is medical, not the excluded category (for example, reconstructive vs. cosmetic).",
      "If a payer's internal guideline added a limit the plan document does not contain, say so explicitly.",
    ],
    include: [
      "The plan's summary of benefits and the exact exclusion clause",
      "Physician statement of the medical purpose of the service",
      "Records showing the service was not elective for your case",
    ],
  },
  {
    code: "CO-97",
    type: "CO",
    title: "Benefit is included in another service",
    plain: "The payer says this is bundled into another service that was already paid.",
    why: "Bundling or ‘global service’ edits that treat two procedures as one.",
    appealable: "often",
    strategy: [
      "Show the two services were distinct — different site, session, or clinical purpose — and use the correct modifier to signal it.",
      "Report the add-on code with the modifier that documents the separate service.",
      "Cite CPT guidance on the modifier rather than arguing the payment amount.",
    ],
    include: [
      "Operative or procedure notes for both services",
      "Corrected claim with the appropriate modifier",
      "CPT or payer policy showing the modifier is recognized",
    ],
  },
  {
    code: "CO-109",
    type: "CO",
    title: "Claim not covered by this payer",
    plain: "The payer says it is not the right plan for this bill.",
    why: "Wrong payer, a plan that terminated, or a member enrolled under a different group.",
    appealable: "sometimes",
    strategy: [
      "Confirm which plan was active on the date of service before appealing; a misrouted claim is a routing fix, not an appeal.",
      "If the payer is correct that it does not cover you, get that in writing so the bill can be routed to the right plan.",
      "If the payer is wrong, supply enrollment records and ask for reprocessing.",
    ],
    include: [
      "Insurance card and group number for the date of service",
      "Enrollment or termination records",
      "The written denial so the claim can be sent to the correct payer",
    ],
  },
  {
    code: "CO-151",
    type: "CO",
    title: "Payer deems the information invalid — no appeal rights",
    plain:
      "The payer says the claim can't be appealed as submitted and must be corrected and resubmitted instead.",
    why: "A claim-level defect the payer treats as procedural rather than a coverage decision.",
    appealable: "sometimes",
    strategy: [
      "Ask in writing whether this was a claim-processing rejection or a benefit determination — the answer decides your route.",
      "If it was a rejection, correct and resubmit; if it was a benefit decision, insist on the appeal process and your member rights.",
      "Request the specific data element the payer rejected so the resubmission is clean.",
    ],
    include: [
      "The rejection detail showing the failed data element",
      "Corrected claim",
      "Written request asking the payer to classify the decision",
    ],
  },
  {
    code: "CO-197",
    type: "CO",
    title: "Precertification or notification absent",
    plain: "The payer says the required pre-approval was never obtained.",
    why: "Authorization was not requested, or was requested for a different code or date.",
    appealable: "often",
    strategy: [
      "If auth was obtained, produce the record; a documented auth nearly always reverses this denial.",
      "If it was not, argue the service was urgent or emergent, or that the plan's own materials did not list it as requiring authorization.",
      "Ask for a retroactive review and request that a clinician, not an administrator, decide it.",
    ],
    include: [
      "Authorization number, date issued and the CPT it covered",
      "Documentation of urgency",
      "The plan's list of services requiring prior authorization",
    ],
  },
  {
    code: "CO-234",
    type: "CO",
    title: "Not covered unless billed with a specific diagnosis",
    plain: "The payer will only pay this service when it is linked to a particular diagnosis.",
    why: "A coverage rule ties the service to a diagnosis list the claim did not meet.",
    appealable: "often",
    strategy: [
      "Ask the payer for the covered-diagnosis list it is applying.",
      "Have the provider document the qualifying diagnosis from the record and resubmit with it linked.",
      "If your diagnosis is clinically equivalent but not listed, ask for an exception with supporting literature.",
    ],
    include: [
      "The payer's covered-diagnosis list or policy",
      "Physician note establishing the qualifying diagnosis",
      "Corrected claim with the diagnosis pointer fixed",
    ],
  },
  {
    code: "CO-4",
    type: "CO",
    title: "Service inconsistent with the modifier used",
    plain: "The payer says the modifier on the claim does not match the service performed.",
    why: "Wrong or missing modifier, or a modifier combination the payer does not allow.",
    appealable: "often",
    strategy: [
      "Confirm the modifier against the operative or procedure note and correct it if wrong.",
      "Resubmit with the accurate modifier and a one-line explanation of what it documents.",
      "If the payer's modifier edit is stricter than CPT guidance, cite the CPT instruction.",
    ],
    include: [
      "Procedure or operative report",
      "Corrected claim with the corrected modifier",
      "CPT modifier guidance, where the payer's edit is more restrictive",
    ],
  },
  {
    code: "CO-8",
    type: "CO",
    title: "Not a medical necessity for this diagnosis",
    plain: "A narrow version of CO-50: the payer accepts the service in general but not for your diagnosis.",
    why: "The diagnosis on the claim sits outside the payer's covered list for that service.",
    appealable: "often",
    strategy: [
      "Get the covered-diagnosis list in writing and compare it with the documented diagnosis.",
      "Argue the clinical rationale for treating this diagnosis, supported by the record and specialty guidance.",
      "Request an external independent review if the internal appeal upholds the denial.",
    ],
    include: [
      "Physician letter of medical necessity",
      "The payer's coverage policy for the service",
      "Evidence or guidelines supporting the diagnosis",
    ],
  },
  {
    code: "PR-1",
    type: "PR",
    title: "Deductible amount",
    plain: "This amount is applied to your annual deductible and is normally your responsibility.",
    why: "The plan applied a covered charge to the member's deductible as designed.",
    appealable: "rarely",
    strategy: [
      "Confirm the remaining deductible on your plan's dashboard before disputing it.",
      "If the deductible was already met, send proof of the prior payments and ask for a correction.",
      "If the service should have been preventive (no cost-sharing), argue that instead.",
    ],
    include: [
      "Accumulator or deductible tracker from the plan",
      "EOBs for the payments you believe satisfied the deductible",
      "Plan language on preventive-care cost-sharing, if relevant",
    ],
  },
  {
    code: "PR-2",
    type: "PR",
    title: "Coinsurance amount",
    plain: "Your share of the cost after the deductible — a percentage the plan sets.",
    why: "Routine cost-sharing on a covered service.",
    appealable: "rarely",
    strategy: [
      "Check the coinsurance percentage against your plan document.",
      "If the service is preventive or in-network with a fixed copay, dispute the percentage applied.",
      "If the provider was out-of-network when you used an in-network facility, argue the ancillary-services rule.",
    ],
    include: [
      "Plan summary showing the coinsurance percentage",
      "Your EOB and the provider's bill",
      "Network status of the facility and the provider",
    ],
  },
  {
    code: "PR-3",
    type: "PR",
    title: "Copayment amount",
    plain: "The fixed fee your plan charges for this visit or prescription.",
    why: "Standard cost-sharing.",
    appealable: "rarely",
    strategy: [
      "Confirm you were charged the correct tier for the service.",
      "If the visit was preventive, argue the copay should not apply at all.",
      "Compare against the specialist-versus-primary-care rate if a tier looks wrong.",
    ],
    include: [
      "Plan summary showing copay tiers",
      "Visit type documentation",
      "Your EOB",
    ],
  },
  {
    code: "PR-49",
    type: "PR",
    title: "Routine or preventive care not covered as billed",
    plain: "The payer treated a visit as routine and applied cost-sharing or exclusion rules.",
    why: "A preventive visit that turned diagnostic mid-encounter, or a service that does not meet the plan's preventive definition.",
    appealable: "sometimes",
    strategy: [
      "Determine whether the visit converted from preventive to diagnostic — if so, modifiers and coding usually fix it.",
      "If the plan must cover it as preventive (ACA plans must cover many preventive services at no cost), cite the requirement.",
      "Ask the provider to itemize which part of the visit was preventive and which was diagnostic.",
    ],
    include: [
      "The plan's preventive-services list",
      "Itemized visit documentation",
      "Corrected claim separating preventive and diagnostic components",
    ],
  },
  {
    code: "PR-96",
    type: "PR",
    title: "Non-covered charge (member responsibility)",
    plain: "The payer says you are responsible for this because it is not a covered benefit.",
    why: "An exclusion, a benefit limit, or a service the payer considers not covered for your diagnosis.",
    appealable: "sometimes",
    strategy: [
      "Ask for the exact plan provision the payer relied on, in writing.",
      "Argue the medical purpose of the service if it is being lumped into an excluded category.",
      "If you were not given advance notice of an out-of-network or non-covered service, raise the notice requirement.",
    ],
    include: [
      "Plan document and the cited exclusion",
      "Physician statement of medical purpose",
      "Any advance-benefit-notice you did or did not receive",
    ],
  },
  {
    code: "PR-204",
    type: "PR",
    title: "Service not covered",
    plain: "The payer classifies the service as outside your benefits and assigns it to you.",
    why: "A benefit limit, a service added after enrollment, or a payer policy that excludes it.",
    appealable: "sometimes",
    strategy: [
      "Request the coverage policy and the effective date the payer is applying.",
      "If the policy changed after you received care, argue that it cannot be applied retroactively.",
      "If the service is covered by your plan document but denied by an internal guideline, hold the payer to the plan document.",
    ],
    include: [
      "Plan document and coverage policy with effective dates",
      "Medical records establishing the service was necessary",
      "The payer's written explanation",
    ],
  },
];

/** Normalizes "CO 50", "co-50", "CO50" and a bare "50" to a matching entry. */
export function findReasonCode(raw?: string | null): ReasonCode | null {
  if (!raw) return null;
  const cleaned = raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!cleaned) return null;

  const exact = REASON_CODES.find((c) => c.code.replace(/[^A-Z0-9]/g, "") === cleaned);
  if (exact) return exact;

  // Bare number, e.g. the letter says "reason 50" without the CO/PR prefix.
  const digits = cleaned.replace(/^[A-Z]+/, "");
  if (!digits || cleaned.length > 4) return null;
  return (
    REASON_CODES.find((c) => c.code.replace(/[^A-Z0-9]/g, "").endsWith(digits)) ?? null
  );
}

/** Renders an entry as grounding text for a prompt. */
export function describeReasonCode(entry: ReasonCode): string {
  return [
    `Code: ${entry.code} (${entry.type})`,
    `Title: ${entry.title}`,
    `What it means: ${entry.plain}`,
    `Why payers apply it: ${entry.why}`,
    `How appealable: ${entry.appealable}`,
    `Appeal strategy: ${entry.strategy.map((s) => `- ${s}`).join(" ")}`,
    `Evidence to include: ${entry.include.join("; ")}`,
  ].join("\n");
}
