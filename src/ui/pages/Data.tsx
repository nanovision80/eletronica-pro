import { useRef, useState } from 'react';
import type { BackupInfo } from '../../domain/api';
import { toBackup } from '../../io/backup';
import { toCsv } from '../../io/csv';
import { rowsFromFile } from '../../io/import';
import { request, send } from '../api';
import { usePanels } from '../panels';
import { download, formatDate, today } from '../parts';
import { useApi, useStock } from '../store';

const size = (n: number) => (n < 1024 * 1024 ? `${Math.ceil(n / 1024)} kB` : `${(n / 1024 / 1024).toFixed(1).replace('.', ',')} MB`);

function FileButton({ label, accept, onFile, disabled }: { label: string; accept: string; onFile: (f: File) => void; disabled?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <input ref={input} type="file" hidden accept={accept} aria-label={label} onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ''; }} />
      <button type="button" disabled={disabled} onClick={() => input.current?.click()}>{label}</button>
    </>
  );
}

export function DataPage() {
  const stock = useStock();
  const panels = usePanels();
  const { data: info, error, reload } = useApi<BackupInfo>('/api/backup');
  const [importError, setImportError] = useState('');
  const [status, setStatus] = useState<{ text: string; bad: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const { items } = stock;

  const importFile = async (file: File) => {
    try {
      setImportError('');
      panels.open({ kind: 'import', rows: rowsFromFile(file.name, await file.arrayBuffer()) });
    } catch (e) {
      setImportError(`${file.name}: ${(e as Error).message}. O estoque não foi alterado.`);
    }
  };

  const task = async (work: () => Promise<string>) => {
    setBusy(true);
    setStatus(null);
    try {
      setStatus({ text: await work(), bad: false });
    } catch (e) {
      setStatus({ text: `${(e as Error).message} Nada foi alterado.`, bad: true });
    } finally {
      setBusy(false);
      await stock.refresh();
      reload();
    }
  };
  const full = () =>
    task(async () => {
      const blob = await (await request('/api/backup/full')).blob();
      download(`estoque-completo-${today()}.zip`, blob);
      await send('POST', '/api/backup/downloaded');
      return 'Cópia completa baixada. Guarde em outro disco ou na nuvem.';
    });
  const restore = (label: string, path: string, body?: File) => {
    if (!window.confirm(`Substituir todo o estoque atual por ${label}? O estado atual fica guardado na lista de cópias.`)) return;
    void task(async () => {
      await request(path, { method: 'POST', ...(body ? { body, headers: { 'content-type': 'application/octet-stream' } } : {}) });
      return `Restaurado: ${label}.`;
    });
  };

  return (
    <>
      <h1>Dados</h1>
      {error && <p className="bad-text">{error}</p>}
      {status && <div className={`notice ${status.bad ? 'bad' : 'good'}`} role="status"><p>{status.text}</p></div>}
      <div className="panels">
        <section className="card">
          <h2>Cópia completa</h2>
          <p>Um arquivo ZIP com o estoque, o histórico e as configurações. É o que restaura tudo em outro computador.</p>
          <p className="muted">{info?.lastDownload ? `Última baixada em ${formatDate(info.lastDownload)}.` : 'Nenhuma baixada ainda.'}</p>
          <div className="row">
            <button type="button" className="primary" disabled={busy} onClick={() => void full()}>Baixar cópia completa</button>
            <FileButton label="Restaurar de um arquivo" accept=".zip,.db" disabled={busy} onFile={(f) => restore(f.name, '/api/backup/restore', f)} />
          </div>
        </section>
        <section className="card">
          <h2>Cópias automáticas</h2>
          <p>Uma por dia em que houve mudança, até 14. Ficam no mesmo disco do programa.</p>
          {info && !info.copies.length && <p className="muted">A primeira será feita em até uma hora após a primeira mudança.</p>}
          <ul className="list">
            {info?.copies.map((c) => (
              <li key={c.name}>
                <span>{formatDate(c.at)} <span className="muted">{size(c.size)}{c.name.startsWith('antes') ? ', antes de uma restauração' : ''}</span></span>
                <button type="button" className="link" disabled={busy} aria-label={`Restaurar ${c.name}`} onClick={() => restore(`a cópia de ${formatDate(c.at)}`, `/api/backup/restore?copy=${encodeURIComponent(c.name)}`)}>Restaurar</button>
              </li>
            ))}
          </ul>
        </section>
        <section className="card">
          <h2>Importar componentes</h2>
          <p>Aceita o backup JSON da versão 1, um JSON daqui ou um CSV de planilha. Você confere cada item antes de gravar.</p>
          <FileButton label="Escolher arquivo JSON ou CSV" accept=".json,.csv" onFile={(f) => void importFile(f)} />
          {importError && <p className="bad-text" role="alert">{importError}</p>}
        </section>
        <section className="card">
          <h2>Exportar componentes</h2>
          <p>Só a lista de peças, sem o histórico. O Markdown serve para o Claude Code e o CSV, para planilhas.</p>
          <div className="row">
            <button type="button" disabled={!items.length} onClick={() => panels.open({ kind: 'markdown' })}>Markdown</button>
            <button type="button" disabled={!items.length} onClick={() => download(`estoque-${today()}.csv`, toCsv(items), 'text/csv')}>CSV</button>
            <button type="button" disabled={!items.length} onClick={() => download(`estoque-${today()}.json`, toBackup(items, stock.catalogId), 'application/json')}>JSON</button>
          </div>
        </section>
        <section className="card">
          <h2>Aviso de estoque baixo</h2>
          <label className="stack">
            <span>Avisar quando restarem estas unidades ou menos</span>
            <input key={stock.lowLimit} className="mono short" inputMode="numeric" defaultValue={stock.lowLimit}
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
              onBlur={(e) => {
                const v = e.target.value.trim();
                if (!/^\d{1,9}$/.test(v)) e.target.value = String(stock.lowLimit);
                else if (Number(v) !== stock.lowLimit) void stock.setLowLimit(Number(v));
              }} />
          </label>
          <p className="muted">Cada peça pode ter o próprio limite, na tela de edição.</p>
        </section>
        <section className="card">
          <h2>Acesso pelo celular</h2>
          {info?.addresses.length ? (
            <>
              <p>No mesmo Wi-Fi, abra no celular:</p>
              <ul className="list">{info.addresses.map((a) => <li key={a}><a href={a}>{a}</a></li>)}</ul>
            </>
          ) : <p className="muted">O servidor não encontrou uma rede ativa.</p>}
          {info && <p className="muted">Pasta dos dados: <code>{info.dataDir}</code></p>}
        </section>
      </div>
    </>
  );
}
