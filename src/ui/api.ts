export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export const OFFLINE = 'Sem conexão com o servidor. Confira se o programa está aberto no computador.';

export async function request(path: string, init: RequestInit = {}): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(path, { ...init, headers: { 'x-estoque': '1', ...init.headers } });
  } catch {
    throw new ApiError(OFFLINE, 0);
  }
  if (res.ok || res.status === 304) return res;
  const body = (await res.json().catch(() => null)) as { message?: string } | null;
  throw new ApiError(body?.message ?? `O servidor respondeu com o erro ${res.status}`, res.status);
}

export async function send<T>(method: string, path: string, body?: unknown, extra: RequestInit = {}): Promise<T> {
  const res = await request(path, {
    method,
    ...(body === undefined ? {} : { body: JSON.stringify(body), headers: { 'content-type': 'application/json' } }),
    ...extra,
  });
  return res.json() as Promise<T>;
}
