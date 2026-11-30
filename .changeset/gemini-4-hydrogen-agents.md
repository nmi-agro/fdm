---
"@nmi-agro/fdm-agents": minor
---

Run Gerrit and the clarify agent on Gemini 4 Hydrogen with thinking level medium by default, and make a Gerrit run faster and cheaper.

- The agents use `ChatGoogle` from `@langchain/google` instead of `ChatGoogleGenerativeAI` from `@langchain/google-genai`, which has no Gemini 4 support. `createDefaultModel` takes an optional third parameter `thinkingLevel` (`null` sends no thinking configuration); ticket triage stays on `gemini-3.5-flash-lite` with the model's own default level. `DEFAULT_MODEL` and `DEFAULT_THINKING_LEVEL` are exported.
- The runners recognise the model's thoughts as text parts marked `thought: true`: the streaming runner forwards them as thinking steps, and both runners leave them out of the final text.
- `simulateFarmPlan` takes `fieldGroups` (fields with identical applications share one group) instead of `fields`, and looks up the crop of each field itself. Its result is compact: norms and fillings as numbers, the nitrogen balance totals, and no nutrient advice per field (shortfalls are still reported in `agronomicWarnings`).
- **Breaking:** `FertilizerPlanSchema` now holds only the `summary` and `fieldSummaries` per group of fields. The applications come from the last simulation: pass `onPlanSimulated` to `createFertilizerPlannerAgent` (it receives `null` when a simulation starts and the plan when it completes) and combine both with the new `assembleFertilizerPlan`. `generateFarmFertilizerPlan` returns the assembled plan.
- **Breaking:** pass the NMI API key with the new `options` parameter of `createFertilizerPlannerAgent` and `createClarifyAgent` (`nmiApiKey`).
- `buildFieldsBlock` builds the field list for both agents, now with the start date of the main cultivation (`b_lu_start` in `FarmFieldSummary`), so the agents no longer need `getFarmFields`.
- The PostHog tracking of the runners takes an optional `sessionId` and `properties`, and uses the run ID as trace ID. `runStreamAgent` takes an optional `runName`.
- New `prefetchFarmData` fetches the crop guide, nutrient advice, legal norms and fertilizers before the run; with the block in the prompt (`buildFertilizerPlanPrompt` takes it as `prefetchedData`), the agents skip their first tool round. `getProductiveFields` returns the fields the agents plan for.
- `getFarmNutrientAdvice` returns the yearly advice without requirements of 0. For grassland, the per-cut advice is only included for harvested or planned cuts with a known dry matter yield, for the matching cut weight; otherwise Gerrit plans against the yearly advice, as for every other crop.
- Fix: from 2026, `searchFertilizers` now leaves out Renure products when the strategy "Renure-producten overwegen" is off. It read `includeRenure` from the top level of the run context, while callers pass it in `strategies`, so the products were never filtered out.
- `searchFertilizers` leaves out the internal `p_id` and empty values, and `simulateFarmPlan` leaves out zero doses and reports nutrient shortfalls and negative organic matter balances in one warning for all fields.
