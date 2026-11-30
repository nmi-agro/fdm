---
"@nmi-agro/fdm-app": patch
---

Gerrit uses Gemini 4 Hydrogen. The server now chooses the model: the Gerrit routes ignore the `geminiModel` request parameter and always use the default model of `@nmi-agro/fdm-agents`, so a user can't pick a more expensive model. Remove the unused `@langchain/google-genai` dependency.
