import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';

const freePort = () =>
  new Promise((resolve) => {
    const s = createServer().listen(0, () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });

let base;
let server;

// The real server runs in its own process, with only the SDK swapped out.
before(async () => {
  const port = await freePort();
  server = spawn(
    process.execPath,
    ['--import', new URL('./register-stub.mjs', import.meta.url).href, fileURLToPath(new URL('../src/server.mjs', import.meta.url))],
    {
      env: {
        ...process.env,
        PORT: String(port),
        SHIM_API_KEY: 'test-key',
        QODER_MODEL: 'qfmodel',
        QODER_PERSONAL_ACCESS_TOKEN: 'stub',
      },
      stdio: ['ignore', 'pipe', 'inherit'],
    },
  );
  await once(server.stdout, 'data'); // the "listening" line
  base = `http://127.0.0.1:${port}`;
});

after(() => server.kill());

const auth = { authorization: 'Bearer test-key' };
const chat = (body) =>
  fetch(`${base}/v1/chat/completions`, {
    method: 'POST',
    headers: { ...auth, 'content-type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
const user = (content) => ({ role: 'user', content });

test('healthz answers without a key', async () => {
  const res = await fetch(`${base}/healthz`);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { ok: true });
});

test('a missing or wrong key is rejected', async () => {
  for (const headers of [{}, { authorization: 'Bearer wrong' }]) {
    const res = await fetch(`${base}/v1/models`, { headers });
    assert.equal(res.status, 401);
    assert.equal((await res.json()).error.type, 'authentication_error');
  }
});

test('lists models in the OpenAI shape', async () => {
  const body = await (await fetch(`${base}/v1/models`, { headers: auth })).json();
  assert.equal(body.object, 'list');
  assert.ok(body.data.some((m) => m.id === 'qfmodel' && m.object === 'model'));
});

test('unknown routes return 404', async () => {
  const res = await fetch(`${base}/v1/embeddings`, { headers: auth });
  assert.equal(res.status, 404);
});

test('rejects bad requests with 400', async () => {
  for (const body of ['not json', {}, { messages: [] }, { messages: [{ role: 'system', content: 'only' }] }]) {
    assert.equal((await chat(body)).status, 400);
  }
});

test('returns a completion with mapped token usage', async () => {
  const body = await (await chat({ messages: [user('hi')] })).json();
  assert.equal(body.object, 'chat.completion');
  assert.equal(body.model, 'qfmodel');
  assert.deepEqual(body.choices[0], {
    index: 0,
    message: { role: 'assistant', content: 'Hello!' },
    finish_reason: 'stop',
  });
  assert.deepEqual(body.usage, { prompt_tokens: 7, completion_tokens: 3, total_tokens: 10 });
});

const sentToSdk = async (body) => {
  const res = await (await chat(body)).json();
  return JSON.parse(res.choices[0].message.content);
};

test('runs with tools off for a single turn and keeps the system prompt apart', async () => {
  const { prompt, options } = await sentToSdk({
    model: 'auto',
    messages: [{ role: 'system', content: 'be terse' }, user('[echo] hi')],
  });
  assert.equal(prompt, '[echo] hi');
  assert.equal(options.systemPrompt, 'be terse');
  assert.equal(options.model, 'auto');
  assert.deepEqual(options.tools, []);
  assert.equal(options.maxTurns, 1);
});

test('flattens a multi-turn history and text content parts into one prompt', async () => {
  const { prompt } = await sentToSdk({
    messages: [user([{ type: 'text', text: '[echo] first' }]), { role: 'assistant', content: 'second' }, user('third')],
  });
  assert.equal(prompt, 'User: [echo] first\n\nAssistant: second\n\nUser: third');
});

test('a failed or throwing run returns 502', async () => {
  for (const marker of ['[run-error]', '[throw]']) {
    const res = await chat({ messages: [user(marker)] });
    assert.equal(res.status, 502);
    assert.equal((await res.json()).error.type, 'api_error');
  }
});

test('streams only the new text in each chunk, then [DONE]', async () => {
  const res = await chat({ stream: true, messages: [user('hi')] });
  assert.match(res.headers.get('content-type'), /text\/event-stream/);
  const events = (await res.text()).split('\n\n').filter(Boolean).map((l) => l.slice('data: '.length));
  assert.equal(events.pop(), '[DONE]');
  const choices = events.map((e) => JSON.parse(e).choices[0]);
  assert.deepEqual(choices.map((c) => c.delta.content).filter(Boolean), ['Hel', 'lo', '!']);
  assert.equal(choices.at(-1).finish_reason, 'stop');
});
