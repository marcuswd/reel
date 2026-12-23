// fetch com uma nova tentativa quando o site pede para esperar (429 Too Many Requests, 503).

export type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;
export type RetryOpts = { tries?: number; timeoutMs?: number; waitMs?: number; maxWaitMs?: number; sleep?: (ms: number) => Promise<void>; fetch?: FetchLike; onRetry?: (ms: number, status: number) => void };

const RETRY = new Set([429, 503]);

/** Resposta HTTP de erro, com o status para quem chamou decidir. */
export class HttpError extends Error {
  constructor(readonly status: number, url: string) { super(`${status} ${url}`); }
}

/** Falha passageira (o site pediu para esperar, ou demorou demais): vale seguir sem ele e tentar mais tarde. */
export const isTransient = (e: unknown) =>
  (e instanceof HttpError && RETRY.has(e.status)) || (e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError"));

/** Espera pedida pelo Retry-After (segundos ou data HTTP), limitada; sem cabeçalho, `fallback`. */
export const retryAfterMs = (header: string | null, fallback: number, max: number, now = Date.now()): number => {
  if (!header) return fallback;
  const sec = Number(header.trim());
  const ms = Number.isFinite(sec) ? sec * 1000 : Date.parse(header) - now;
  return Number.isFinite(ms) ? Math.min(max, Math.max(0, ms)) : fallback;
};

/** fetch que tenta de novo em 429/503, esperando o Retry-After (até `maxWaitMs`). Devolve a última resposta. */
export const fetchRetry = async (url: string, init: RequestInit = {}, o: RetryOpts = {}): Promise<Response> => {
  const { tries = 2, timeoutMs, waitMs = 5000, maxWaitMs = 15000, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), fetch: f = fetch, onRetry } = o;
  // um prazo novo a cada tentativa (um AbortSignal só venceria durante a espera)
  const once = () => f(url, timeoutMs ? { ...init, signal: AbortSignal.timeout(timeoutMs) } : init);
  let r = await once();
  for (let i = 1; i < tries && RETRY.has(r.status); i++) {
    const ms = retryAfterMs(r.headers.get("retry-after"), waitMs * i, maxWaitMs);
    onRetry?.(ms, r.status);
    await sleep(ms);
    r = await once();
  }
  return r;
};
