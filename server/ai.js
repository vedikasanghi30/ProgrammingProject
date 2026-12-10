// Talks to a local Ollama server. Everything model-specific lives here, so
// swapping in another provider later only means replacing this one file.

class AiError extends Error {
  constructor(message, status = 503) {
    super(message);
    this.name = 'AiError';
    this.status = status;
  }
}

function createAi({
  baseUrl = process.env.OLLAMA_URL || 'http://localhost:11434',
  model = process.env.OLLAMA_MODEL || 'llama3.2:3b',
  timeoutMs = 120000,
  fetchImpl = fetch,
} = {}) {
  // messages: [{ role: 'system'|'user'|'assistant', content }]. Returns the reply text.
  async function chat(messages, { maxTokens = 300, temperature = 0.3 } = {}) {
    let res;
    try {
      res = await fetchImpl(`${baseUrl}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model, stream: false, messages, options: { num_predict: maxTokens, temperature } }),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (e) {
      if (e && e.name === 'TimeoutError') {
        throw new AiError('The AI model took too long to answer. Try a shorter or simpler request.', 504);
      }
      throw new AiError('Cannot reach the AI model. Make sure Ollama is running (run "ollama serve").', 503);
    }
    if (res.status === 404) throw new AiError(`The model "${model}" is not installed. Run "ollama pull ${model}".`, 503);
    if (!res.ok) throw new AiError('The AI model returned an error.', 502);
    const data = await res.json().catch(() => null);
    const text = data && data.message && typeof data.message.content === 'string' ? data.message.content.trim() : '';
    if (!text) throw new AiError('The AI model returned an empty answer. Please try again.', 502);
    return text;
  }

  // Is Ollama reachable, and is the model downloaded?
  async function status() {
    try {
      const res = await fetchImpl(`${baseUrl}/api/tags`, { signal: AbortSignal.timeout(3000) });
      if (!res.ok) return { available: false, model, reason: 'Ollama returned an error.' };
      const data = await res.json();
      const names = (data.models || []).map((m) => m.name);
      const installed = names.includes(model) || names.includes(`${model}:latest`);
      return installed
        ? { available: true, model }
        : { available: false, model, reason: `The model "${model}" is not installed. Run "ollama pull ${model}".` };
    } catch {
      return { available: false, model, reason: 'Cannot reach Ollama. Start it with "ollama serve".' };
    }
  }

  return { chat, status, model };
}

module.exports = { createAi, AiError };
