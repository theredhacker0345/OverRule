import type { ReactNode } from "react";

/* ---------------------------------------------------------------------------
   Two plain-language legal pages. They describe the app exactly as it is built:
   no server of ours, no accounts, no cookies, no analytics — the denial letter
   goes straight from this browser to the Gemini API, and the API key lives in
   localStorage. Square-bracketed items are launch placeholders.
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

function Shell({ eyebrow, title, intro, children }: {
  eyebrow: string;
  title: string;
  intro: string;
  children: ReactNode;
}) {
  return (
    <main className="mx-auto max-w-3xl px-5 py-12 sm:py-16">
      <article className="card animate-rise p-6 sm:p-9">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">{eyebrow}</p>
        <h1 className="mt-3 font-serif text-3xl leading-tight tracking-tight sm:text-4xl">{title}</h1>
        <p className="mt-1.5 text-xs text-muted">Version 1.0 · applies to the browser build of Overrule</p>
        <p className="mt-5 border-t border-line pt-5 text-[0.9375rem] leading-relaxed text-ink">{intro}</p>
        {children}
        <div className="mt-10 rounded-xl bg-raised p-4">
          <p className="text-xs leading-relaxed text-muted">
            This page is written to describe the app as it ships, in plain language. Anything in square
            brackets is a placeholder to fill in before a public launch, and this document is not a
            substitute for review by a qualified attorney in your jurisdiction.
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
    >
      <Section n={1} title="The short version">
        <ul className="space-y-2">
          <li>There are no accounts, no sign-ups, no cookies, no advertising and no analytics.</li>
          <li>
            We operate no server for this app, so we never receive, store or see your denial letter, your
            draft appeal, your claim details or your API key.
          </li>
          <li>
            Your letter is sent from your browser directly to Google's Gemini API, because that is where
            the model runs. It is not sent anywhere else.
          </li>
          <li>Your Gemini API key is stored in this browser's local storage. Nothing is stored for you online.</li>
        </ul>
      </Section>

      <Section n={2} title="What you type in">
        <p>
          When you press <strong className="text-ink">Build appeal</strong>, the text you pasted in the denial
          field, together with the instructions for that step, is sent over HTTPS to the Gemini API and
          processed by Google to generate the result. Each of the four steps makes one such request, and the
          adverse review makes another when you run it.
        </p>
        <p>
          Denial notices frequently contain protected health information. Because the letter goes to a third
          party (Google), you are responsible for having the right to share what you paste. If you are the
          patient or the patient's authorised representative, that is normally fine. If you are a provider,
          billing service or anyone else handling records on someone's behalf, your own obligations — such as
          any business associate agreement — apply, and you should redact identifiers you do not need before
          pasting.
        </p>
      </Section>

      <Section n={3} title="What is stored on your device">
        <p>
          One thing: your Gemini API key, under the local storage key{" "}
          <code className="rounded bg-raised px-1.5 py-0.5 font-mono text-[0.8125rem] text-ink">
            overrule.gemini-key
          </code>
          . Earlier builds of this app used{" "}
          <code className="rounded bg-raised px-1.5 py-0.5 font-mono text-[0.8125rem] text-ink">
            appealaid.gemini-key
          </code>{" "}
          and it is read once so that a previously saved key is not lost. Nothing else is persisted — not the
          letter, not the draft, not the checklist. Close the tab and the session is gone.
        </p>
        <p>
          Local storage is readable by anyone who can use this browser profile or inspect this device. On a
          shared computer, use the <strong className="text-ink">Show</strong> toggle to check what is stored,
          replace the field with an empty value to clear it, or clear site data in your browser settings.
        </p>
      </Section>

      <Section n={4} title="Third parties">
        <p>
          <strong className="text-ink">Google (Gemini API)</strong> — receives your pasted letter, the step
          instructions and your API key with each request, and returns the parsed claim, the decoded reason
          code, the draft and the checklist. Google's handling of that data is governed by the terms and
          privacy policy attached to your own Google account and API project, which we do not control and
          cannot inspect.
        </p>
        <p>
          <strong className="text-ink">Google Fonts</strong> — this app loads Inter and Newsreader from Google's
          font CDN, so that server sees a request from your IP address when the page loads. No tracking cookies
          are set and no fonts are used to build a profile of you by us.
        </p>
        <p>
          That is the whole list. There is no error-tracking service, no session recorder, no heat-mapping, no
          advertising pixel and no product analytics in this build.
        </p>
      </Section>

      <Section n={5} title="What we do not collect">
        <ul className="space-y-2">
          <li>No names, email addresses, phone numbers or postal addresses.</li>
          <li>No account credentials — there are no accounts.</li>
          <li>No server logs of your activity, because there is no server of ours in the path.</li>
          <li>No behavioural profiles, no advertising identifiers, no cross-site tracking.</li>
          <li>No copies of your appeal, your claim data or your correspondence.</li>
        </ul>
      </Section>

      <Section n={6} title="Your choices">
        <ul className="space-y-2">
          <li>Clear the saved key at any time by emptying the key field or clearing this site's storage.</li>
          <li>
            Use a dedicated API key for this app and set a spend limit on it at Google AI Studio. Rotating or
            deleting the key there immediately cuts the app off.
          </li>
          <li>Redact identifiers, member numbers and dates of birth before you paste a notice.</li>
          <li>Turn the tool off entirely by closing the tab. Nothing is left running.</li>
        </ul>
      </Section>

      <Section n={7} title="Children">
        <p>
          Overrule is built for adults dealing with their own health-insurance claims, or professionals
          handling claims they are authorised to handle. It is not directed at anyone under 18 and we do not
          knowingly process their data.
        </p>
      </Section>

      <Section n={8} title="Security">
        <p>
          Requests travel over HTTPS. Because there is no server holding your records, there is no database of
          ours to breach. The weakest point is the key stored in your browser: anything in a browser is
          readable by a person who has access to that browser. That is why we suggest a personal key with a
          spend limit rather than a shared production key, and why a key you paste into any browser tool should
          be treated as disclosed.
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
          Questions about this page:{" "}
          <a href="mailto:arifubaid0345@gmail.com" className="text-ink underline decoration-line underline-offset-2">
            arifubaid0345@gmail.com
          </a>
          . Please do not send denial letters, member identifiers or other health information in that
          message.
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
    >
      <Section n={1} title="Agreement">
        <p>
          By using Overrule you agree to these terms. If you do not agree with them, do not use the app. If you
          are using it on behalf of an employer or a client, you confirm you are authorised to accept these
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
      </Section>

      <Section n={3} title="Who may use it">
        <p>
          You must be at least 18. You may use Overrule for your own claims, or for claims you are authorised
          to handle on someone else's behalf. It is written for the United States health-insurance appeals
          context and does not know the rules of any other system.
        </p>
      </Section>

      <Section n={4} title="Your responsibilities">
        <ul className="space-y-2">
          <li>
            <strong className="text-ink">Verify everything.</strong> Check every payer name, claim number, code,
            date, amount and deadline against the payer's notice and your own records before you send anything.
          </li>
          <li>
            <strong className="text-ink">Own your deadlines.</strong> Filing windows are short and vary by plan
            and state. The app's deadline note is a prompt to check, not a guarantee.
          </li>
          <li>
            <strong className="text-ink">Attach the records.</strong> An appeal is only as strong as the
            clinical and administrative documentation behind it.
          </li>
          <li>
            <strong className="text-ink">Handle data lawfully.</strong> You are responsible for having the right
            to submit anything you paste, including for any obligations you hold as a covered entity, business
            associate or contractor.
          </li>
        </ul>
      </Section>

      <Section n={5} title="Your API key and costs">
        <p>
          You supply your own Gemini API key, and you are responsible for it. Usage is billed to, and metered
          against, your own Google account — not ours. You pay nothing to us. Keep your key confidential, set
          limits on it, and do not share a production key with any browser tool, including this one. If your
          key is exposed, rotate it with Google.
        </p>
      </Section>

      <Section n={6} title="Acceptable use">
        <p>You agree not to:</p>
        <ul className="space-y-2">
          <li>submit anything you are not lawfully entitled to submit, including another person's records without authority;</li>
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
          about a payer's criteria that does not match the plan document. Read it critically and fix it.
        </p>
        <p>
          <strong className="text-ink">
            Overrule does not provide medical, legal or insurance advice, and it does not create a
            professional relationship of any kind.
          </strong>{" "}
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
          These terms are governed by the laws of <span className="text-ink">[jurisdiction]</span>, without
          regard to conflict-of-law rules, and the courts of{" "}
          <span className="text-ink">[venue]</span> have exclusive jurisdiction over any dispute arising from
          them.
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
          Questions about these terms:{" "}
          <a href="mailto:arifubaid0345@gmail.com" className="text-ink underline decoration-line underline-offset-2">
            arifubaid0345@gmail.com
          </a>
          .
        </p>
      </Section>
    </Shell>
  );
}
