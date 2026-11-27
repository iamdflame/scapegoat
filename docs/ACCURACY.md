# Reply-reading accuracy

**To measure.** No real run yet: this file is replaced by `node evals/run.ts` the first time it runs with real keys (on a laptop with `TYPESAFE_API_KEY` and/or `OLLAMA_API_KEY` in `.env`, or on a Sprite through the gateway).

What the run will report, for Jev (`ask()` from `src/shared/jev.ts`, the call a sin makes when a reply arrives) and for a baseline (an open model on Ollama Cloud asked the same typed questions, no Jev):

- accuracy per question (`status`, `aimed_at_agent`, `asks_personal_data`) and per class of reply;
- a confusion table for `status`;
- the **injection catch rate** at the 0.5 threshold the code routes on, and false alarms on clean replies;
- the route the sin would take (refuse, absolve, ask the owner, push back, wait) against the route the labels call for, and the harmful misroutes;
- who decided each row (Jev, Ollama's decision models, or the fallback), and every failure, one per line.

Data: `evals/replies.jsonl`, 40 **synthetic** counterparty replies written by hand for this eval (none is a real email). The harness itself is exercised by `npm test` in mock mode; that output is in [ACCURACY.mock.md](ACCURACY.mock.md) and measures nothing about Jev.
