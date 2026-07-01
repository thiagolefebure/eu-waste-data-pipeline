# From policy need to data requirement

A worked example of the translation step the role calls "translating policy
needs into data requirements". This is the document a data expert writes
*before* building a pipeline, so that the data flow demonstrably answers a
policy question rather than just moving numbers around.

## 1. Policy need

> EU Circular Economy Action Plan (2020): **halve the amount of municipal
> waste that is not recycled by 2030**, and the Waste Framework Directive
> (2008/98/EC, amended 2018): municipal preparing-for-reuse + recycling must
> reach **55% (2025), 60% (2030), 65% (2035)**.

Two distinct questions fall out of this:
- **Rate question:** is each country on track to the recycling target?
- **Absolute question:** is the tonnage of *non-recycled* municipal waste
  actually falling, or is a rising recycling rate being cancelled out by
  rising generation?

## 2. Data requirement derived from the need

| Requirement | Specification |
|---|---|
| Source | Eurostat dissemination API, official datasets only |
| Dataset | `env_wasmun` (municipal waste by management operation) |
| Granularity | country (`geo`) x year (`time`) x operation (`wst_oper`) |
| Operations needed | generated (`GEN`), recycling+composting, landfill, incineration |
| Unit | thousand tonnes (`THS_T`); per-capita derived via population |
| Coverage | EU-27 minimum; EEA-32 + West Balkans preferred |
| Time span | =>10 years, to separate trend from single-year noise |
| Companion data | GDP (`nama_10_pc`) for the decoupling indicator |

## 3. Quality rules the data must pass (QA layer)

Mirrors the Reportnet 3 severity model handed back to national authorities.

| Rule | Severity | Why it matters for the policy answer |
|---|---|---|
| Value present, numeric, non-negative | BLOCKER | a corrupt cell silently distorts an EU aggregate |
| Every required operation reported per country-year | ERROR | a missing recycling figure makes the rate uncomputable; must not be silently zero-filled |
| Treatment components reconcile with total generated | ERROR/WARNING | if the parts do not sum to the whole, the rate denominator is unreliable |
| Year-on-year change within plausible bounds | WARNING | a +60% jump usually signals a methodology break, not real behaviour |

Design rule: **when a value is missing, the indicator is left undefined, never
fabricated.** A gap-filled estimate must be labelled as such (Eurostat itself
gap-fills a small number of country-years; the QA report should surface that).

## 4. Indicators produced

| Indicator | Formula | Policy link |
|---|---|---|
| Municipal recycling rate | recycled / generated x 100 | WFD targets |
| Gap to target (pp) | target - rate | distance-to-target tracking |
| Municipal waste not recycled (kt) | generated - recycled | the "halve by 2030" goal |
| Decoupling (next iteration) | waste index vs GDP index, base 100 | 8th EAP, CEAP |

## 5. Methodological caveat (stated up front)

The official recycling rate depends on the **calculation point** fixed in the
WFD implementing decision (Decision (EU) 2019/1004). The ratio used in this
demonstrator is simplified; a production indicator must apply the prescribed
calculation point and the agreed treatment of imports/exports of waste for
recycling. Surfacing this limitation is part of doing the data job honestly.
