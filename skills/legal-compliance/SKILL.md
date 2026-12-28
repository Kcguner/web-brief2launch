---
name: legal-compliance
description: Use when the user directly asks for legal or compliance work (privacy, cookies, KVKK/GDPR, terms of use). Produces a documented legal review package; it is not legal advice. For a full website build or redesign, use website-master first.
---

# Legal & Compliance

> **Not legal advice; have a lawyer approve it before publication.** An
> engineering checklist for what a website must contain and how to implement
> it. Every privacy policy, cookie notice, KVKK aydınlatma metni, and terms of
> use must be reviewed by a qualified lawyer in the applicable jurisdiction.

## Purpose

Ensure the site discloses what it collects, why, and for how long; obtains
valid consent where required; and publishes the policies visitors and
regulators expect. Produce `docs/legal-review.md` plus the policy pages, and
record whether a lawyer reviewed them. Supporting files: `checklist.md`
(jurisdiction matrix and page contents).

## Inputs

- `docs/brief.md`: jurisdictions, personal-data scope, payments, target users.
- Actual data flows: forms, analytics, cookies, third-party embeds, auth,
  payments, logs, email tools.
- Company legal identity: registered name, address, contact, representative.

## Steps

1. Inventory every data flow: category, purpose, legal basis, storage location,
   retention period, receivers (analytics, fonts, maps, video embeds, chat
   widgets, CDNs).
2. Determine regimes from the brief: KVKK (Türkiye), GDPR (EU/EEA), UK GDPR,
   CCPA/CPRA (California), or none. Record each and its trigger.
3. Cookie consent: under GDPR-style regimes only strictly necessary cookies
   load before consent; block non-essential scripts until opt-in.
4. Draft: privacy policy / gizlilik politikası; cookie policy and settings;
   KVKK aydınlatma metni (Turkish data subjects); terms of use / kullanım
   şartları; Impressum/company details if required; refund, shipping, and
   cancellation policy when selling; accessibility statement if conformance is
   claimed.
5. Consent UI: granular categories, accept and reject equally prominent, no
   pre-ticked boxes, easy withdrawal, persistent settings link.
6. Data-subject rights (access, correction, deletion, portability, objection)
   with a contact channel and response time.
7. Forms: purpose at collection, minimum fields, explicit consent where the
   legal basis requires it, link to the policy.
8. Third-party embeds: no tracking scripts before consent; privacy-preserving
   alternatives where possible.
9. Retention: a period per category and a deletion mechanism.
10. Security-adjacent duties: breach notification path, processor agreements
    (DPA) for vendors, record of processing activities.
11. Write `docs/legal-review.md` in the user's language: each requirement,
    status (met / missing / needs counsel), owner.
12. Ask for counsel review; record reviewer name and date, or that review is
    pending.

## Checklist

- [ ] Inventory covers every form, cookie, and third-party script; each
      jurisdiction identified with its trigger.
- [ ] Privacy policy published and linked from every page footer.
- [ ] Cookie policy published; consent banner blocks non-essential scripts.
- [ ] Accept and reject equally prominent; withdrawal possible.
- [ ] KVKK aydınlatma metni published when Turkish data subjects exist.
- [ ] Terms of use when the site has accounts, payments, or UGC; refund,
      shipping, and cancellation terms for sales.
- [ ] Data-subject request channel and response time stated.
- [ ] Retention per data category; processor agreements (DPA) for vendors;
      breach notification path documented.
- [ ] No personal data in analytics URLs, logs, or error reports.
- [ ] Legal review by counsel recorded, or explicitly pending.

## Completion criteria

- `docs/legal-review.md` exists and lists every requirement with a status.
- Every required policy page is reachable from the footer and returns HTTP 200.
- A consent test shows non-essential cookies absent before opt-in, present
  after it, and rejection honored on reload.
- No item is "missing" without a written user acceptance.
- Counsel review is recorded, or the report states clearly that it is pending
  and the release gate treats that as a blocker for regulated projects.

## Output

- `docs/legal-review.md`; policy pages in the site source; consent component
  and its configuration; `docs/data-flows.md` if the inventory needs its own
  file.

## On failure

- No company legal details: list the exact fields needed; mark policy pages as
  drafts, not publishable.
- Jurisdictions unclear: default to the strictest plausible regime and say so;
  never silently pick the lightest.
- Consent vendor requested: map categories and verify blocking; reject a banner
  that only logs clicks.
- Counsel review unavailable before launch: state the risk plainly, require
  explicit written acceptance, flag it in the final gate.
- Legal advice requested: decline to give an opinion; provide the checklist and
  point to a qualified lawyer.
- Record failures and lessons in `docs/ledger.md` per `../website-master/ledger-rule.md`.
