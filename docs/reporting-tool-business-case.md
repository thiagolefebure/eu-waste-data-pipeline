# Business case — front-loading validation in the waste data reporting exchange

*A worked analysis demonstrating the EEA task "analysing reporting-tool business
cases and contributing to the improvement of data exchange systems". Figures are
illustrative with stated assumptions, not EEA operational data.*

## 1. Context

The EEA receives waste data from ~32 reporting countries across several legal
obligations — municipal waste, packaging, WEEE, end-of-life vehicles, batteries,
waste oils and related domains. Submission and quality control run through
**Reportnet 3**, which already supports automated quality control with a
`BLOCKER / ERROR / WARNING / INFO` severity model.

For several waste flows, two frictions remain:

- **Rule coverage is partial** — flow-specific business rules (completeness of
  required operations, components reconciling with reported totals, plausibility
  of year-on-year change) are not uniformly encoded.
- **Feedback arrives late** — providers often receive substantive quality
  feedback *after* submission, inside the next review cycle.

The combined effect is correction loops between the EEA and national
authorities that delay a complete, consistent dataset.

## 2. Problem statement

Late-surfacing errors create rework cycles, each adding weeks of round-tripping;
the burden falls hardest on small national reporting teams; and the gaps in
question (missing operations, sums that do not reconcile, implausible jumps) are
exactly the class of issue that deterministic rules catch cheaply — *if* the
rules run early and their output is transparent to the provider.

## 3. Objective

Reduce correction cycles and improve timeliness and completeness by making
waste-flow validation (i) more complete in rule coverage and (ii) available to
providers earlier — before or at the moment of submission — **without
duplicating Reportnet's infrastructure**.

## 4. Options considered

| # | Option | Description | Effort | Where validation runs |
|---|--------|-------------|--------|------------------------|
| 0 | Baseline | Keep current post-submission QC; partial waste rule coverage | — | EEA, after submission |
| A | Open rule set + self-service validator | Publish the waste validation rules as an open spec and ship a lightweight validator providers run locally before uploading | Low | Provider, pre-submission |
| B | Validation-as-a-service at upload | Encode the fuller waste rule set into the portal QC so checks run synchronously at upload, returning a transparent machine-readable report | Medium | Portal, at submission |
| C | Schema-driven guided submission | Templated submission with inline validation and guided correction | High | Portal, during entry |

**Option A** — pros: very low cost (the rule set already exists as code), no
portal change, immediate goodwill with the reporters' community of practice,
works offline. Cons: adoption is voluntary; does not guarantee clean data enters
the flow.

**Option B** — pros: largest rework reduction, because errors cannot enter the
flow unflagged; transparent feedback at the moment it is most actionable. Cons:
requires integration work with Reportnet and coordination with IT developers.

**Option C** — pros: best long-term reporter experience, lowest structural error
rate. Cons: highest cost; larger change-management and adoption risk.

## 5. Evaluation against criteria

Scored qualitatively (●●● strong … ○ weak) for the decision.

| Criterion | A | B | C |
|---|---|---|---|
| Reduces EEA rework cycles | ●● | ●●● | ●●● |
| Lowers reporter burden | ●● | ●●● | ●●● |
| Implementation cost (lower is better) | ●●● | ●● | ○ |
| Reuses existing assets (rule set) | ●●● | ●●● | ●● |
| Transparency / auditability | ●●● | ●●● | ●● |
| Adoption risk (lower is better) | ●●● | ●● | ● |
| Time to first value | ●●● | ●● | ○ |

## 6. Illustrative cost-benefit

*Assumptions (illustrative): ~32 countries × ~6 waste obligations ≈ 190 annual
submissions; ~25% currently require at least one correction cycle; a cycle
averages ~4 weeks of elapsed round-tripping and a few hours of EEA and provider
effort each.*

- Baseline rework: ~48 correction cycles/year, ~190 cumulative weeks of delay.
- Front-loading (B) plausibly prevents the deterministic share of these — the
  completeness, reconciliation and plausibility errors — estimated at ~60–70%
  of cycles. That removes roughly **30 correction cycles/year** and the
  associated delay, and shifts the remaining effort from late rework to a
  one-time rule-authoring investment that amortises across all flows.
- Option A captures a fraction of the same benefit at a fraction of the cost,
  and is the cheapest way to validate demand before committing to B.

The point is directional, not precise: the marginal cost of an additional rule
is near zero once the framework exists, while each prevented correction cycle
saves coordinated effort across two organisations.

## 7. Recommendation

**Phase the work: A → B, with C as a longer-horizon option.**

1. **Phase 1 (A).** Publish the waste validation rule set as an open spec and a
   self-service validator. Low cost, immediate value, builds the community of
   practice, and surfaces which rules matter most in practice.
2. **Phase 2 (B).** Promote the validated rule set into synchronous portal QC so
   clean data is the default, prioritising flows with the highest correction
   rates first.
3. **Phase 3 (C).** Consider guided submission for the flows where structural
   error rates remain high after B.

The rule engine in this repository (`pipeline/qa.py`, with the Reportnet
severity model) is a concrete starting asset for Phase 1.

## 8. Stakeholders and dependencies

- **European Commission services** — authoritative legal definitions, targets,
  and calculation points the rules must encode.
- **National authorities** — adopters of Phase 1; their feedback shapes the
  rule set and the community of practice.
- **Reportnet / IT developers** — integration partners for Phase 2.
- **Subject experts** — rule definition and severity calibration per flow.

## 9. Risks and mitigations

| Risk | Mitigation |
|---|---|
| Low voluntary uptake of the self-service validator (A) | Co-design rules with reporters; publish clear "how to fix" guidance per rule |
| Rules too strict → false positives erode trust | Calibrate severities; start permissive (WARNING) and promote to ERROR with evidence |
| Integration scope creep in Phase 2 | Scope to the highest-correction-rate flows first; reuse the Phase 1 rule set unchanged |
| Methodology drift (e.g. calculation point changes) | Keep targets and rule parameters in version-controlled config, not code |

## 10. Success metrics

- Share of submissions passing validation on first attempt (↑).
- Number and elapsed duration of correction cycles per flow (↓).
- Time from submission to publishable, complete dataset (↓).
- Reporter satisfaction within the community of practice (↑).
- Rule coverage per waste flow (↑), tracked over time.
