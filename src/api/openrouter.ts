import { APP_TITLE, MODELS, OPENROUTER_BASE, REQUEST_TIMEOUT_MS } from '../config';

export type ApiErrorKind = 'auth' | 'credit' | 'rate' | 'nomodel' | 'network' | 'timeout' | 'server' | 'bad';

export class ApiError extends Error {
  kind: ApiErrorKind;
  status?: number;
  constructor(kind: ApiErrorKind, message: string, status?: number) {
    super(message);
    this.kind = kind;
    this.status = status;
  }
}

export interface ChatMessage { role: 'system' | 'user' | 'assistant'; content: string }

function headers(key: string): HeadersInit {
  return {
    Authorization: `Bearer ${key}`,
    'Content-Type': 'application/json',
    'HTTP-Referer': location.origin + location.pathname,
    'X-Title': APP_TITLE,
  };
}

function classify(status: number, message: string): ApiError {
  const m = message.toLowerCase();
  if (status === 401 || status === 403 && m.includes('key')) return new ApiError('auth', message, status);
  if (status === 402) return new ApiError('credit', message, status);
  if (status === 429) return new ApiError('rate', message, status);
  if (status === 404 || m.includes('no endpoints') || m.includes('not a valid model') || m.includes('model not found') || m.includes('data policy')) {
    return new ApiError('nomodel', message, status);
  }
  if (status >= 500 || status === 408) return new ApiError('server', message, status);
  return new ApiError('bad', message, status);
}

async function errorFrom(res: Response): Promise<ApiError> {
  let msg = res.statusText;
  try {
    const j = await res.json();
    msg = j?.error?.message ?? JSON.stringify(j);
  } catch { /* not JSON */ }
  return classify(res.status, msg);
}

/** Fetch with a timeout that can be refreshed (for streams that are still alive). */
function timed(ms: number) {
  const ctrl = new AbortController();
  let timer = setTimeout(() => ctrl.abort(), ms);
  return {
    signal: ctrl.signal,
    bump: () => { clearTimeout(timer); timer = setTimeout(() => ctrl.abort(), ms); },
    done: () => clearTimeout(timer),
  };
}

function wrapFetchError(e: unknown): unknown {
  if (e instanceof ApiError) return e;
  if (e instanceof DOMException && e.name === 'AbortError') return new ApiError('timeout', 'The request took too long.');
  if (e instanceof TypeError) return new ApiError('network', e.message); // fetch() network failure / CORS
  return e;
}

export async function validateKey(key: string): Promise<void> {
  const t = timed(20_000);
  try {
    const res = await fetch(`${OPENROUTER_BASE}/key`, { headers: headers(key), signal: t.signal });
    if (!res.ok) throw await errorFrom(res);
  } catch (e) {
    throw wrapFetchError(e);
  } finally {
    t.done();
  }
}

export interface ChatOptions {
  key: string;
  model: string;
  messages: ChatMessage[];
  temperature?: number;
  json?: boolean;
  onToken?: (t: string) => void;
}

/** One chat completion. Streams if onToken is given. */
export async function chat(o: ChatOptions): Promise<string> {
  const stream = !!o.onToken;
  const body: Record<string, unknown> = {
    model: o.model,
    messages: o.messages,
    temperature: o.temperature ?? 0.7,
    stream,
  };
  if (o.json) body.response_format = { type: 'json_object' };
  const t = timed(REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(`${OPENROUTER_BASE}/chat/completions`, {
      method: 'POST', headers: headers(o.key), body: JSON.stringify(body), signal: t.signal,
    });
    if (!res.ok) throw await errorFrom(res);
    if (!stream) {
      const j = await res.json();
      if (j.error) throw classify(j.error.code ?? 500, j.error.message ?? 'Unknown error');
      const text: string = j.choices?.[0]?.message?.content ?? '';
      if (!text.trim()) throw new ApiError('server', 'The model returned an empty answer.');
      return text;
    }
    // SSE stream
    const reader = res.body!.getReader();
    const dec = new TextDecoder();
    let buf = '';
    let text = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      t.bump();
      buf += dec.decode(value, { stream: true });
      let nl: number;
      while ((nl = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, nl).trim();
        buf = buf.slice(nl + 1);
        if (!line.startsWith('data:')) continue; // comments like ": OPENROUTER PROCESSING"
        const data = line.slice(5).trim();
        if (data === '[DONE]') continue;
        try {
          const j = JSON.parse(data);
          if (j.error) throw classify(j.error.code ?? 500, j.error.message ?? 'Stream error');
          const tok: string = j.choices?.[0]?.delta?.content ?? '';
          if (tok) { text += tok; o.onToken!(tok); }
        } catch (e) {
          if (e instanceof ApiError) throw e;
        }
      }
    }
    if (!text.trim()) throw new ApiError('server', 'The model returned an empty answer.');
    return text;
  } catch (e) {
    throw wrapFetchError(e);
  } finally {
    t.done();
  }
}

/**
 * Try models in order, moving on when one is unavailable, overloaded or
 * rate-limited upstream. Auth/credit errors stop immediately.
 */
export async function withModelFallback<T>(
  first: string | null,
  run: (model: string) => Promise<T>,
  onSwitch?: (model: string) => void,
): Promise<{ result: T; model: string }> {
  const order = first ? [first, ...MODELS.filter((m) => m !== first)] : [...MODELS];
  let lastErr: ApiError | null = null;
  let sawRate = false;
  for (let i = 0; i < order.length; i++) {
    const model = order[i];
    if (i > 0) onSwitch?.(model);
    try {
      return { result: await run(model), model };
    } catch (e) {
      const err = wrapFetchError(e);
      if (!(err instanceof ApiError)) throw err; // not an HTTP problem (e.g. bad JSON): caller decides
      lastErr = err;
      if (err.kind === 'auth' || err.kind === 'credit' || err.kind === 'network') throw err;
      if (err.kind === 'rate') sawRate = true;
      // nomodel / server / timeout / rate / bad: try the next model
    }
  }
  if (sawRate) throw new ApiError('rate', lastErr?.message ?? 'Rate limited');
  throw new ApiError('nomodel', lastErr?.message ?? 'No model available');
}

export function modelLabel(id: string): string {
  return id.replace(/:free$/, '') + ' (free)';
}
