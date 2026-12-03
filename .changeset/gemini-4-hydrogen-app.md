---
"@nmi-agro/fdm-app": patch
---

Gerrit uses Gemini 4 Hydrogen and makes a plan faster and cheaper: the plan is taken from Gerrit's last calculation instead of being written out again, and the farm data (crop guide, nutrient advice, norms and fertilizers) is fetched in advance for both the questions and the plan. For grassland with cuts of known yield, Gerrit uses the advice per cut for the matching cut weight. The cut weight of a harvest is now classified by `classifyYieldClass` from `@nmi-agro/fdm-calculator`. The server now chooses the model: the Gerrit routes ignore the `geminiModel` request parameter, so a user can't pick a more expensive model. The clarify and plan runs of one attempt share a PostHog AI session, with properties to compare runs. Remove the unused `@langchain/google-genai` dependency.
