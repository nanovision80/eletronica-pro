import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { CommitRow, StockResponse } from '../domain/api';
import type { Component, Draft } from '../domain/component';
import type { DupAction, Row } from '../domain/review';
import { ApiError, request, send } from './api';

const POLL = 10_000;
const QUANTITY_DELAY = 600;

function useStockState() {
  const [data, setData] = useState<StockResponse | null>(null);
  const [offline, setOffline] = useState('');
  const [error, setError] = useState('');
  /** Cliques em + e − ainda não confirmados pelo servidor. */
  const [pending, setPending] = useState<Record<string, number>>({});
  const etag = useRef('');
  /** Revisão que está na tela. */
  const shownRev = useRef(0);
  const timers = useRef(new Map<string, { delta: number; timer: number }>());

  const refresh = useCallback(async () => {
    const revAtStart = shownRev.current;
    try {
      const res = await request('/api/components', { headers: etag.current ? { 'if-none-match': etag.current } : {} });
      setOffline('');
      if (res.status === 304) return;
      const body = (await res.json()) as StockResponse;
      // Descarta a resposta que ficou para trás enquanto outra, mais nova, chegava. Sem outra no meio,
      // revisão menor é troca de verdade da pasta de dados, e vale.
      if (shownRev.current !== revAtStart && body.rev < shownRev.current) return;
      shownRev.current = body.rev;
      etag.current = res.headers.get('etag') ?? '';
      setData(body);
    } catch (e) {
      setOffline((e as Error).message);
    }
  }, []);

  // Mantém PC e celular em dia: consulta leve, que só traz dados quando algo mudou.
  useEffect(() => {
    void refresh();
    const tick = () => document.visibilityState === 'visible' && void refresh();
    const timer = setInterval(tick, POLL);
    document.addEventListener('visibilitychange', tick);
    window.addEventListener('focus', tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
      window.removeEventListener('focus', tick);
    };
  }, [refresh]);

  const run = useCallback(
    async (work: () => Promise<unknown>): Promise<boolean> => {
      try {
        await work();
        setError('');
        return true;
      } catch (e) {
        setError((e as Error).message);
        return false;
      } finally {
        await refresh();
      }
    },
    [refresh],
  );

  /** Envia já os cliques acumulados e devolve o item como ficou no servidor. */
  const flush = useCallback(
    async (id: string, keepalive = false): Promise<Component | undefined> => {
      const entry = timers.current.get(id);
      if (!entry) return undefined;
      clearTimeout(entry.timer);
      timers.current.delete(id);
      let saved: Component | undefined;
      try {
        if (entry.delta) saved = await send<Component>('POST', `/api/components/${id}/quantity`, { delta: entry.delta }, { keepalive });
        setError('');
      } catch (e) {
        setError((e as Error).message);
      }
      // Valor confirmado e clique pendente mudam juntos, para o número não piscar. Se uma consulta já trouxe
      // versão mais nova, com a mudança de outro aparelho, ela fica: o etag já é o dela, e nada a traria de novo.
      if (saved) setData((d) => d && { ...d, items: d.items.map((c) => (c.id === id && saved.version > c.version ? saved : c)) });
      setPending(({ [id]: old = 0, ...rest }) => (old === entry.delta ? rest : { ...rest, [id]: old - entry.delta }));
      await refresh();
      return saved;
    },
    [refresh],
  );

  useEffect(() => {
    const leave = () => [...timers.current.keys()].forEach((id) => void flush(id, true));
    window.addEventListener('pagehide', leave);
    return () => window.removeEventListener('pagehide', leave);
  }, [flush]);

  const items = useMemo<Component[]>(() => {
    const list = data?.items ?? [];
    return Object.keys(pending).length
      ? list.map((c) => (pending[c.id] ? { ...c, quantity: Math.max(0, c.quantity + pending[c.id]!) } : c))
      : list;
  }, [data, pending]);

  return {
    ready: data !== null,
    items,
    rev: data?.rev ?? 0,
    catalogId: data?.catalogId ?? '',
    lowLimit: data?.lowLimit ?? 0,
    userName: data?.userName ?? '',
    offline,
    error,
    clearError: () => setError(''),
    flush,
    refresh,
    /** Executa uma gravação qualquer, mostra o erro, se houver, e atualiza a tela. */
    task: run,
    commit: (rows: Row[], reason: 'cadastro' | 'importação') =>
      run(() =>
        send('POST', '/api/components/commit', {
          reason,
          rows: rows.filter((r) => r.include).map(({ draft, action, original }): CommitRow => ({ draft, ...(action ? { action } : {}), ...(original ? { original } : {}) })),
        }),
      ),
    edit: (item: Component, draft: Draft, action?: DupAction) =>
      run(() => send('PUT', `/api/components/${item.id}`, { draft, version: item.version, action })),
    /** Junta cliques seguidos em um só ajuste, para o histórico não ficar cheio de "+1". */
    adjust(id: string, delta: number) {
      const old = timers.current.get(id);
      if (old) clearTimeout(old.timer);
      const total = (old?.delta ?? 0) + delta;
      timers.current.set(id, { delta: total, timer: window.setTimeout(() => void flush(id), QUANTITY_DELAY) });
      setPending((p) => ({ ...p, [id]: (p[id] ?? 0) + delta }));
    },
    async count(id: string, value: number, shown: number) {
      await flush(id);
      return run(() => send('POST', `/api/components/${id}/quantity`, { set: value, from: shown }));
    },
    remove: async (id: string) => {
      await flush(id);
      return run(() => send('DELETE', `/api/components/${id}`));
    },
    restore: (id: string) => run(() => send('POST', `/api/components/${id}/restore`)),
    setLowLimit: (lowLimit: number) => run(() => send('PUT', '/api/settings', { lowLimit })),
    setUserName: (userName: string) => run(() => send('PUT', '/api/settings', { userName })),
  };
}

export type StockStore = ReturnType<typeof useStockState>;
const StockContext = createContext<StockStore | null>(null);

export function StockProvider({ children }: { children: ReactNode }) {
  return <StockContext value={useStockState()}>{children}</StockContext>;
}

export function useStock(): StockStore {
  return useContext(StockContext)!;
}

/** Busca dados de uma tela e refaz a busca quando o estoque muda. */
export function useApi<T>(path: string): { data: T | null; error: string; reload: () => void } {
  const { rev } = useStock();
  const [state, setState] = useState<{ data: T | null; error: string }>({ data: null, error: '' });
  const [round, setRound] = useState(0);
  useEffect(() => {
    let live = true;
    request(path)
      .then((r) => r.json() as Promise<T>)
      .then((data) => live && setState({ data, error: '' }))
      .catch((e: ApiError) => live && setState((s) => ({ ...s, error: e.message })));
    return () => {
      live = false;
    };
  }, [path, rev, round]);
  return { ...state, reload: () => setRound((n) => n + 1) };
}
