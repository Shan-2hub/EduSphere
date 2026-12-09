# AI/agent workflow design

## Prompt version
`edusphere-assistant-v1` is the current deterministic local assistant contract. It only references course lesson records the authenticated learner is enrolled in. The core LMS remains usable if AI is disabled.

## Workflow
User request → JWT authentication → course enrollment/role check → authorized course records → deterministic response with evidence labels → user review.
For consequential authoring workflows: request → authorization → read-only plan → `AWAITING_APPROVAL` → instructor/author/admin approval → audit event. No write operation is executed by the assistant.

## Current provider boundary and limitations
The default is deterministic local behavior, not a hosted LLM. `AI_PROVIDER`, `OPENAI_BASE_URL`, `OPENAI_API_KEY`, and `OPENAI_MODEL` are reserved configuration boundaries; a hosted provider adapter, embeddings/vector database and streaming are not implemented in this time-boxed baseline. No credentials are committed. The current retrieval implementation is lexical, not vector similarity. `KnowledgeChunk` stores tenant/owner/role metadata and retrieval filters records by access scope.

## Evaluation
Use `services/learning/evaluation/golden_cases.json` as the starter fixed evaluation set. Add tests for groundedness, refusal on unauthorized content, prompt injection, missing evidence, conflicting records, repeated tool requests and latency/cost when a real provider is connected.
