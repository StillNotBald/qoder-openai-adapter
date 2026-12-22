// Loaded with --import in the server process: swaps the Qoder SDK for the stub.
import { registerHooks } from 'node:module';

const stubUrl = new URL('./sdk-stub.mjs', import.meta.url).href;
registerHooks({
  resolve: (specifier, context, next) =>
    specifier === '@qoder-ai/qoder-agent-sdk' ? { url: stubUrl, shortCircuit: true } : next(specifier, context),
});
