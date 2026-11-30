---
"@nmi-agro/fdm-agents": minor
---

Run Gerrit and the clarify agent on Gemini 4 Hydrogen with thinking level medium by default. The agents now use `ChatGoogle` from `@langchain/google` instead of `ChatGoogleGenerativeAI` from `@langchain/google-genai`, which has no Gemini 4 support. `createDefaultModel` takes an optional third parameter `thinkingLevel` (`null` sends no thinking configuration); ticket triage stays on `gemini-3.5-flash-lite` with the model's own default level. The runners now recognise the model's thoughts as text parts marked `thought: true`: the streaming runner forwards them as thinking steps, and both runners leave them out of the final text.
