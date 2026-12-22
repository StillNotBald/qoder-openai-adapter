# qoder-openai-adapter

A tiny **OpenAI-compatible** (`/v1/chat/completions`) HTTP server backed by the
**official [Qoder Agent SDK](https://docs.qoder.com/cli/sdk/overview)**. Point any
OpenAI-style client (your own coding or QA agent, an OpenAI SDK, Cursor) at
it and get Qoder-hosted models, **without running the Qoder IDE, terminal, or CLI
front-end**.

It is for developers who already have a Qoder account and tools that speak the
OpenAI API.

**Status:** version 0.1.0, a small single-file server
([`src/server.mjs`](src/server.mjs)) for personal use. The tests cover request
handling, prompt building, error mapping and streaming against a stub SDK. They
do not call Qoder.

> **Why:** the Qoder desktop app and CLI are heavy for a script that only needs a
> completion. This adapter talks to Qoder through its official SDK with your own
> Personal Access Token, and runs each request with **tools disabled** and **a
> single turn**, as close to a plain completion as Qoder allows.

## Terms and access

- Uses the **official** `@qoder-ai/qoder-agent-sdk` and your **own** Qoder
  Personal Access Token.
- Not affiliated with or endorsed by Qoder.
- **Check [Qoder's Terms of Service](https://qoder.com) for your plan before
  use.** You are responsible for staying within your plan's terms and limits.

## Free model

At the time of writing (October 2026), a Free Qoder plan enables one model at no
cost, `qfmodel` (Qwen3.8-Flash). This is Qoder's offer and may change. Paid plans
enable more models, which draw plan credits.

## Setup

Requires Node 24.

```bash
npm install                 # pulls the official SDK + its worker runtime
cp .env.example .env        # then edit .env and paste your pt-... token
npm start                   # http://127.0.0.1:8787
```

## Use

```bash
curl http://127.0.0.1:8787/v1/chat/completions \
  -H 'content-type: application/json' \
  -d '{"model":"qfmodel","messages":[{"role":"user","content":"reverse a string in python"}]}'
```

OpenAI client config: base URL `http://127.0.0.1:8787/v1`, any api key (or the
`SHIM_API_KEY` you set). `stream: true` is supported. `GET /v1/models` lists the
Qoder model ids.

## Integrate into your coding/QA agent

Any OpenAI-compatible client works. Set the base URL and a key. No SDK
changes, no Qoder app.

**OpenAI Python SDK**
```python
from openai import OpenAI
client = OpenAI(base_url="http://127.0.0.1:8787/v1", api_key="unused")  # or your SHIM_API_KEY
r = client.chat.completions.create(model="qfmodel",
    messages=[{"role": "user", "content": "review this diff for bugs ..."}])
print(r.choices[0].message.content)
```

**OpenAI Node SDK**
```js
import OpenAI from "openai";
const client = new OpenAI({ baseURL: "http://127.0.0.1:8787/v1", apiKey: "unused" });
const r = await client.chat.completions.create({ model: "qfmodel",
  messages: [{ role: "user", content: "review this diff for bugs ..." }] });
```

**Env-var style (LangChain, LlamaIndex, many agents)**
```bash
export OPENAI_BASE_URL=http://127.0.0.1:8787/v1
export OPENAI_API_KEY=unused
```

A runnable, dependency-free QA example is in [`examples/agent_example.py`](examples/agent_example.py).

## Benchmark harness (`eval/`)

A small grader to compare any OpenAI-compatible model on coding tasks with
**hidden test cases** (correctness, not vibes), including efficiency limits and a
bug-fix task. See [`eval/README.md`](eval/README.md).

## Tests

```bash
npm test                    # no token, network or install needed
```

## Limitations

- No tool-call passthrough; no `temperature`/`top_p`/`logprobs`.
- Token usage fields may be `0` (Qoder doesn't always report counts).
- Multi-message histories are flattened into one single-turn prompt.
- A stream that fails part-way still ends with `finish_reason: "stop"`. If the SDK
  throws, the text ends with `[error: ...]`; if it only reports a failed run,
  nothing marks the failure.
- The server listens on all network interfaces and has no login by default. Set
  `SHIM_API_KEY`, or anyone who can reach the port, and any web page open in your
  browser, can spend your quota.
- You bring your own Qoder account, token, and quota.

## License

MIT — see [LICENSE](LICENSE).
