---
"@nmi-agro/fdm-agents": minor
---

Run Gerrit and the clarify agent on Gemini 4 Hydrogen with thinking level medium by default, and make a Gerrit run faster and cheaper.

- The agents use `ChatGoogle` from `@langchain/google` instead of `ChatGoogleGenerativeAI` from `@langchain/google-genai`, which has no Gemini 4 support. `createDefaultModel` takes an optional third parameter `thinkingLevel` (`null` sends no thinking configuration); ticket triage stays on `gemini-3.5-flash-lite` with the model's own default level. `DEFAULT_MODEL` and `DEFAULT_THINKING_LEVEL` are exported.
- The runners recognise the model's thoughts as text parts marked `thought: true`: the streaming runner forwards them as thinking steps, and both runners leave them out of the final text.
- `simulateFarmPlan` takes `fieldGroups` (fields with identical applications share one group) instead of `fields`, and looks up the crop of each field itself. Its result is compact: norms and fillings as numbers, the nitrogen balance totals, and no nutrient advice per field (shortfalls are still reported in `agronomicWarnings`).
- **Breaking:** `FertilizerPlanSchema` now holds only the `summary` and `fieldSummaries` per group of fields. The applications come from the last simulation: pass `onPlanSimulated` to `createFertilizerPlannerAgent` and combine both with the new `assembleFertilizerPlan`. `generateFarmFertilizerPlan` returns the assembled plan.
- **Breaking:** pass the NMI API key with the new `options` parameter of `createFertilizerPlannerAgent` and `createClarifyAgent` (`nmiApiKey`).
- `buildFieldsBlock` builds the field list for both agents, now with the start date of the main cultivation (`b_lu_start` in `FarmFieldSummary`), so the agents no longer need `getFarmFields`.
- The PostHog tracking of the runners takes an optional `sessionId` and `properties`, and uses the run ID as trace ID. `runStreamAgent` takes an optional `runName`.
