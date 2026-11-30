---
"@nmi-agro/fdm-app": patch
---

Gerrit uses Gemini 4 Hydrogen and makes a plan faster and cheaper: the plan is taken from Gerrit's last calculation instead of being written out again. The server now chooses the model: the Gerrit routes ignore the `geminiModel` request parameter, so a user can't pick a more expensive model. The clarify and plan runs of one attempt share a PostHog AI session, with properties to compare runs. Remove the unused `@langchain/google-genai` dependency.
