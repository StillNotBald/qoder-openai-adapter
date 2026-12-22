// Stands in for @qoder-ai/qoder-agent-sdk so the tests need no token, no
// network and no install. Markers in the prompt pick the scripted reply.
export const accessTokenFromEnv = () => ({ type: 'stub' });
export const shutdownDaemon = async () => {};

const assistant = (text) => ({ type: 'assistant', message: { content: [{ type: 'text', text }] } });
const success = (result, usage) => ({ type: 'result', subtype: 'success', result, usage });

export async function* query({ prompt, options }) {
  if (prompt.includes('[throw]')) throw new Error('stub failure');
  if (prompt.includes('[run-error]')) {
    yield { type: 'result', subtype: 'error_max_turns', is_error: true };
    return;
  }
  // [echo] returns what the server passed to the SDK.
  if (prompt.includes('[echo]')) {
    yield success(JSON.stringify({ prompt, options }));
    return;
  }
  // Partial messages carry the whole text so far, then the result adds a tail.
  yield assistant('Hel');
  yield assistant('Hello');
  yield success('Hello!', { input_tokens: 7, output_tokens: 3 });
}
