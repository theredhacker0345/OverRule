import type { ReactNode } from "react";

/* ---------------------------------------------------------------------------
   Two plain-language legal pages for the browser demo build of Overrule.

   They describe the app as it actually ships: no backend of ours, no accounts,
   no cookies, no analytics. Input text either stays in this browser (local
   model) or is sent from the browser to the cloud provider you select, using a
   key you supply. Provider keys and model choices are saved in this browser's
   local storage. Deployment-specific details (contact channel, governing law,
   venue) are labelled template defaults, not facts about a registered entity.
--------------------------------------------------------------------------- */

function Section({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <section className="mt-9">
      <h2 className="flex items-baseline gap-3 font-serif text-xl font-medium tracking-tight">
        <span className="font-sans text-xs font-semibold tabular-nums text-accent">{n}</span>
        {title}
      </h2>
      <div className="mt-3 space-y-3 text-[0.9375rem] leading-relaxed text-muted">{children}</div>
    </section>
  );
}

function Code({ children }: { children: ReactNode }) {
  return (
    <code className="rounded bg-raised px-1.5 py-0.5 font-mono text-[0.8125rem] text-ink">{children}</code>
  );
}

function Callout({ title, children }: { title: string; children: ReactNode }) {
  return (
    <aside className="mt-6 rounded-xl border border-accent/30 bg-accent-soft p-4">
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent">{title}</p>
      <div className="mt-2 space-y-2 text-[0.9375rem] leading-relaxed text-ink">{children}</div>
    </aside>
  );
}

function Shell({ eyebrow, title, intro, notice, children }: {
  eyebrow: string;
  title: string;
  intro: string;
  notice: ReactNode;
  children: ReactNode;
}) {
  return (
    <main className="mx-auto max-w-3xl px-5 py-12 sm:py-16">
      <article className="card animate-rise p-6 sm:p-9">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">{eyebrow}</p>
        <h1 className="mt-3 font-serif text-3xl leading-tight tracking-tight sm:text-4xl">{title}</h1>
        <p className="mt-1.5 text-xs text-muted">
          Version 1.1 · updated 13 December 2026 · applies to the browser demo build of Overrule
        </p>
        <p className="mt-5 border-t border-line pt-5 text-[0.9375rem] leading-relaxed text-ink">{intro}</p>
        <Callout title="Read this first">{notice}</Callout>
        {children}
        <div className="mt-10 rounded-xl bg-raised p-4">
          <p className="text-xs leading-relaxed text-muted">
            This page describes the browser demo of Overrule in plain language. It is not legal advice, has
            not been reviewed by an attorney, and makes no promise about any outcome. Items marked
            &ldquo;template default&rdquo; (contact channel, governing law and venue) are illustrative
            examples for a real deployment to review and replace with counsel — they are not facts about a
            registered company.
          </p>
        </div>
      </article>
    </main>
  );
}

export function PrivacyPolicy() {
  return (
    <Shell
      eyebrow="Legal"
      title="Privacy policy"
      intro="Overrule is a browser tool with no backend of ours behind it. This page explains the short list of things that do move, where they move to, and what stays on your own device."
      notice={
        <>
          <p>
            Overrule is a drafting aid, not a health service, law firm or medical provider. It does not give
            legal, medical or insurance advice, and it cannot guarantee the outcome of an appeal.
          </p>
          <p>
            There is no server of ours in the path: your text either stays in this browser or goes to the
            cloud provider you choose, under a key you supply.
          </p>
        </>
      }
    >
      <Section n={1} title="The short version">
        <ul className="space-y-2">
          <li>There are no accounts, no sign-ups, no cookies, no advertising and no analytics.</li>
          <li>
            We operate no server for this app, so we never receive, store or see your denial letter, your
            draft appeal, your claim details or any API key you enter.
          </li>
          <li>
            With a <strong className="text-ink">local model</strong> selected, your letter is processed
            entirely in this browser. Nothing you type leaves the device.
          </li>
          <li>
            With a <strong className="text-ink">cloud provider</strong> selected, your letter is sent from
            this browser straight to that provider&rsquo;s API over HTTPS — Google Gemini, Anthropic (Claude)
            or OpenAI, whichever you pick. It is not sent anywhere else.
          </li>
          <li>
            Your API keys and model choices are saved in this browser&rsquo;s local storage. Nothing is stored
            for you online by us.
          </li>
        </ul>
      </Section>

      <Section n={2} title="What you type in, and where it goes">
        <p>
          When you press <strong className="text-ink">Build appeal</strong>, the text you pasted in the denial
          field, together with the instructions for that step, is handed to the model for processing. Each of
          the four build steps makes one such request, and the adverse review makes another when you run it.
        </p>
        <p>
          In <strong className="text-ink">local</strong> mode that processing happens on your own device
          through WebLLM; the text is never transmitted. In <strong className="text-ink">cloud</strong> mode
          it is transmitted over HTTPS to the provider you selected and processed by that provider to
          generate the result, under that provider&rsquo;s own terms and privacy policy — which we do not
          control and cannot inspect.
        </p>
        <p>
          Denial notices frequently contain protected health information. Because a cloud provider is a third
          party, you are responsible for having the right to share what you paste. If you are the patient or
          the patient&rsquo;s authorized representative, that is normally fine. If you are a provider,
          billing service or anyone else handling records on someone&rsquo;s behalf, your own obligations —
          such as any business associate agreement — apply, and you should redact identifiers you do not need
          before pasting. If you want the text to stay on your device, choose a local model instead.
        </p>
      </Section>

      <Section n={3} title="What is stored on your device">
        <p>
          Only your AI settings and a cache of the model lists. They live in this browser&rsquo;s local
          storage under these keys:
        </p>
        <ul className="space-y-2">
          <li>
            <Code>overrule.provider</Code> — which mode is active (local, Google, Anthropic or OpenAI).
          </li>
          <li>
            <Code>overrule.gemini-key</Code>, <Code>overrule.openai-key</Code> and{" "}
            <Code>overrule.anthropic-key</Code> — the API keys you enter, one per cloud provider.
          </li>
          <li>
            <Code>overrule.model.google</Code>, <Code>overrule.model.openai</Code>,{" "}
            <Code>overrule.model.anthropic</Code> and <Code>overrule.local-model</Code> — your model picks.
          </li>
          <li>
            <Code>overrule.models.google</Code>, <Code>overrule.models.openai</Code> and{" "}
            <Code>overrule.models.anthropic</Code> — the model list each provider returned, cached so a reload
            does not refetch it. Each cached list is tagged with a partial fingerprint of the key that fetched
            it (the key&rsquo;s length and last four characters only) so the app can tell when you change keys;
            the full key is not stored in that cache.
          </li>
        </ul>
        <p>
          Earlier builds used <Code>appealaid.gemini-key</Code> and the provider value <Code>gemini</Code>;
          those are read once so a previously saved key is not lost. Nothing else is persisted — not the
          letter, not the draft, not the checklist. Close the tab and the session is gone.
        </p>
        <p>
          Local storage is readable by anyone who can use this browser profile or inspect this device. On a
          shared computer, clear the key field, use the <strong className="text-ink">Show</strong> toggle to
          check what is stored, or clear site data in your browser settings.
        </p>
      </Section>

      <Section n={4} title="Third parties">
        <p>
          <strong className="text-ink">Cloud providers (only if you select one)</strong> — Google Gemini,
          Anthropic (Claude) or OpenAI receives the pasted letter, the step instructions and the API key for
          that provider with each request, and returns the parsed claim, the decoded reason code, the draft
          and the checklist. Their handling of that data is governed by the terms and privacy policy of your
          own account and API project with that provider, which we do not control. A key is only ever sent to
          the provider it belongs to.
        </p>
        <p>
          <strong className="text-ink">Local model host</strong> — in local mode the model weights are fetched
          from the model host&rsquo;s CDN on first use and cached in this browser. That host sees a download
          request from your IP address, but not your letter.
        </p>
        <p>
          <strong className="text-ink">Google Fonts</strong> — this app loads Inter and Newsreader from
          Google&rsquo;s font CDN, so that server sees a request from your IP address when the page loads. No
          tracking cookies are set and no fonts are used to build a profile of you by us.
        </p>
        <p>
          That is the whole list. There is no error-tracking service, no session recorder, no heat-mapping,
          no advertising pixel and no product analytics in this build.
        </p>
      </Section>

      <Section n={5} title="What we do not collect">
        <ul className="space-y-2">
          <li>No names, email addresses, phone numbers or postal addresses.</li>
          <li>No account credentials — there are no accounts.</li>
          <li>No server logs of your activity, because there is no server of ours in the path.</li>
          <li>No behavioral profiles, no advertising identifiers, no cross-site tracking.</li>
          <li>No copies of your appeal, your claim data or your correspondence.</li>
        </ul>
      </Section>

      <Section n={6} title="Your choices">
        <ul className="space-y-2">
          <li>Choose a local model if you want the letter text to stay on your device.</li>
          <li>Clear a saved key at any time by emptying the key field or clearing this site&rsquo;s storage.</li>
          <li>
            Use dedicated keys with spend limits at each provider. Rotating or deleting a key there
            immediately cuts the app off.
          </li>
          <li>Redact identifiers, member numbers and dates of birth before you paste a notice.</li>
          <li>Turn the tool off entirely by closing the tab. Nothing is left running.</li>
        </ul>
      </Section>

      <Section n={7} title="Children">
        <p>
          Overrule is built for adults dealing with their own health-insurance claims, or professionals
          handling claims they are authorized to handle. It is not directed at anyone under 18 and we do not
          knowingly process their data.
        </p>
      </Section>

      <Section n={8} title="Security">
        <p>
          Requests travel over HTTPS. Because there is no server holding your records, there is no database
          of ours to breach. The weakest point is a key stored in your browser: anything in a browser is
          readable by a person who has access to that browser. That is why we suggest a personal key with a
          spend limit rather than a shared production key, and why a key you paste into any browser tool
          should be treated as disclosed. Local mode avoids transmitting the letter at all, but still runs in
          your browser.
        </p>
      </Section>

      <Section n={9} title="Changes to this policy">
        <p>
          If the app changes in a way that alters what moves and where, this page is updated and its version
          line changes. Continued use after an update means you accept the revised page. Because there are no
          accounts, there is no mailing list to notify — this page is the notice.
        </p>
      </Section>

      <Section n={10} title="Contact">
        <p>
          This is a demo build and no support inbox is monitored. For a real deployment, publish a monitored
          address and replace the illustrative one below. <strong className="text-ink">Template default
          (not a live address):</strong>{" "}
          <a href="mailto:privacy@overrule.example" className="text-ink underline decoration-line underline-offset-2">
            privacy@overrule.example
          </a>
          . The <Code>.example</Code> domain is reserved for examples and does not route to a real mailbox.
          Please do not send denial letters, member identifiers or other health information to any demo
          contact channel.
        </p>
      </Section>
    </Shell>
  );
}

export function TermsOfService() {
  return (
    <Shell
      eyebrow="Legal"
      title="Terms and conditions"
      intro="These terms govern your use of Overrule. They are short because the tool is small: a drafting aid that runs in your browser and produces documents for you to review and file yourself."
      notice={
        <>
          <p>
            Overrule is a drafting aid, not a law firm, medical provider or insurer. Nothing here is legal,
            medical or insurance advice, no professional relationship is created, and no appeal outcome is
            guaranteed. You review and file every document yourself.
          </p>
        </>
      }
    >
      <Section n={1} title="Agreement">
        <p>
          By using Overrule you agree to these terms. If you do not agree with them, do not use the app. If you
          are using it on behalf of an employer or a client, you confirm you are authorized to accept these
          terms for them.
        </p>
      </Section>

      <Section n={2} title="What Overrule is">
        <p>
          Overrule is a drafting tool. It reads a health-insurance denial notice you paste in, explains the
          reason code, writes a draft appeal letter and lists records you may still need. That is all it does.
        </p>
        <p>
          Overrule is not a health plan, provider, clearinghouse, insurance broker, law firm or patient
          advocacy service. It does not act as your representative, does not file anything for you, does not
          contact your payer and cannot amend your claim. You remain the person filing the appeal.
        </p>
        <p>
          Output comes from a language model and is a starting draft for a human to review — never a finished
          legal or medical document. No attorney-client, clinician-patient or other professional relationship
          is created by using it.
        </p>
      </Section>

      <Section n={3} title="Who may use it">
        <p>
          You must be at least 18. You may use Overrule for your own claims, or for claims you are authorized
          to handle on someone else&rsquo;s behalf. It is written for the United States health-insurance
          appeals context and does not know the rules of any other system.
        </p>
      </Section>

      <Section n={4} title="Your responsibilities">
        <ul className="space-y-2">
          <li>
            <strong className="text-ink">Verify everything.</strong> Check every payer name, claim number,
            code, date, amount and deadline against the payer&rsquo;s notice and your own records before you
            send anything. The draft may contain mistakes or placeholders you must fill in.
          </li>
          <li>
            <strong className="text-ink">Own your deadlines.</strong> Filing windows are short and vary by plan
            and state. The app&rsquo;s deadline note is a prompt to check, not a guarantee.
          </li>
          <li>
            <strong className="text-ink">Attach the records.</strong> An appeal is only as strong as the
            clinical and administrative documentation behind it.
          </li>
          <li>
            <strong className="text-ink">Handle data lawfully.</strong> You are responsible for having the
            right to submit anything you paste, including for any obligations you hold as a covered entity,
            business associate or contractor.
          </li>
          <li>
            <strong className="text-ink">Seek professional guidance.</strong> For questions about care,
            coverage or your legal rights, consult your treating clinician, your plan documents and a licensed
            professional.
          </li>
        </ul>
      </Section>

      <Section n={5} title="Your API key and costs">
        <p>
          For cloud use you supply your own API key, and you are responsible for it. Usage is billed to, and
          metered against, your own account with that provider — not ours. You pay nothing to us. Local mode
          needs no key and no account. Keep any key confidential, set limits on it, and do not share a
          production key with any browser tool, including this one. If a key is exposed, rotate it with the
          provider.
        </p>
      </Section>

      <Section n={6} title="Acceptable use">
        <p>You agree not to:</p>
        <ul className="space-y-2">
          <li>submit anything you are not lawfully entitled to submit, including another person&rsquo;s records without authority;</li>
          <li>use the tool to create fraudulent, misleading or knowingly inaccurate claims or correspondence;</li>
          <li>use it to practise law, medicine or insurance adjusting without the licence and authority those activities require;</li>
          <li>resell the output as legal advice, medical advice, or as the work of a licensed professional when it is not;</li>
          <li>interfere with, probe or overload the app or any service it depends on.</li>
        </ul>
      </Section>

      <Section n={7} title="Generated output and no professional advice">
        <p>
          Output is produced by a large language model from the material you provide. It can be incomplete,
          inaccurate, or wrong about your plan, your code or your clinical history, and it may state something
          about a payer&rsquo;s criteria that does not match the plan document. Read it critically and fix it.
        </p>
        <p>
          <strong className="text-ink">
            Overrule does not provide medical, legal or insurance advice, and it does not create a
            professional relationship of any kind.
          </strong>{" "}
          It has not been reviewed by an attorney and makes no claim of compliance with any law or standard.
          For decisions about care, coverage or your rights, consult your treating clinician, your plan
          documents and a licensed professional. No outcome on appeal is promised, implied or guaranteed — the
          payer decides.
        </p>
      </Section>

      <Section n={8} title="Ownership">
        <p>
          You keep your content: your denial notice, your claim data and anything you add. We claim no rights
          over it. Text generated for you by the app is yours to use, edit, file and publish as you see fit.
          The app itself — its interface, brand mark, reason-code knowledge base and source code as shipped —
          remains ours.
        </p>
      </Section>

      <Section n={9} title="No warranty">
        <p>
          Overrule is provided "as is" and "as available", without warranties of any kind, express or implied,
          including merchantability, fitness for a particular purpose, accuracy and non-infringement. We do not
          warrant that it will be uninterrupted, error-free, or that any model output will be accurate or fit
          to submit.
        </p>
      </Section>

      <Section n={10} title="Limitation of liability">
        <p>
          To the maximum extent permitted by law, we are not liable for indirect, incidental, special,
          consequential, exemplary or punitive damages, or for lost coverage, denied claims, missed deadlines,
          lost profits, lost records or the cost of substitute services. Our total aggregate liability for all
          claims relating to Overrule is limited to the amount you have paid us in the twelve months before the
          event giving rise to the claim. You pay nothing to use Overrule, so that amount is USD 0.
        </p>
        <p>
          Nothing here excludes or limits liability that cannot lawfully be excluded or limited, including for
          fraud, or for death or personal injury caused by negligence where such limits are not permitted.
        </p>
      </Section>

      <Section n={11} title="Changes and termination">
        <p>
          We may change, suspend or discontinue the app, or these terms, at any time. The version line on this
          page shows which version applies. Because there is no account to close and your data lives in your own
          browser, you stop using the service simply by not using it.
        </p>
      </Section>

      <Section n={12} title="Governing law">
        <p>
          <strong className="text-ink">Template default for this demo, to be reviewed by counsel before any
          real deployment:</strong> these terms are governed by the laws of the State of Delaware, USA,
          without regard to its conflict-of-law rules, and the state and federal courts located in Delaware,
          USA have exclusive jurisdiction over any dispute arising from them. This is a generic drafting
          default, not a statement about where Overrule or its operator is based or registered.
        </p>
      </Section>

      <Section n={13} title="Severability and entire agreement">
        <p>
          If any provision of these terms is found unenforceable, the rest stays in force. These terms, together
          with the privacy policy, are the whole agreement between you and us about Overrule.
        </p>
      </Section>

      <Section n={14} title="Contact">
        <p>
          This is a demo build and no support inbox is monitored. For a real deployment, publish a monitored
          address and replace the illustrative one below. <strong className="text-ink">Template default
          (not a live address):</strong>{" "}
          <a href="mailto:legal@overrule.example" className="text-ink underline decoration-line underline-offset-2">
            legal@overrule.example
          </a>
          . The <Code>.example</Code> domain is reserved for examples and does not route to a real mailbox.
        </p>
      </Section>
    </Shell>
  );
}
