import { useState, type FormEvent } from 'react';
import type { SearchSite } from '../domain/api';
import { request, send } from './api';
import { usePanels } from './panels';
import { Dialog, FileButton, fileSize, ServerError } from './parts';
import { PartPicker } from './PartPicker';
import { useApi, useStock } from './store';

const MAX = 50 * 1024 * 1024;

export interface DatasheetDraft {
  /** Ausente ao enviar um PDF novo. */
  id?: string;
  title: string;
  reference: string;
  components: string[];
}

/** Links que abrem a busca da referência em outros sites. Os endereços vêm do config.json. */
export function SearchSites({ query }: { query: string }) {
  const sites = useApi<SearchSite[]>('/api/searches').data;
  if (!sites?.length) return null;
  return (
    <p className="sites">
      <span className="muted">Procurar “{query}” em</span>
      {sites.map((s) => <a key={s.name} href={s.url.replaceAll('{q}', encodeURIComponent(query))} target="_blank" rel="noopener noreferrer">{s.name}</a>)}
    </p>
  );
}

export function DatasheetForm({ draft, onClose }: { draft: DatasheetDraft; onClose: () => void }) {
  const stock = useStock();
  const panels = usePanels();
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState(draft.title);
  const [reference, setReference] = useState(draft.reference);
  const [components, setComponents] = useState(draft.components);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const choose = (f: File) => {
    if (f.size > MAX) return setError(`${f.name} tem ${fileSize(f.size)}. O limite é 50 MB.`);
    setError('');
    setFile(f);
    if (!title.trim() || title === file?.name.replace(/\.pdf$/i, '')) setTitle(f.name.replace(/\.pdf$/i, ''));
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!draft.id && !file) return setError('Escolha o arquivo PDF.');
    if (!title.trim()) return setError('Informe o título.');
    setError('');
    setBusy(true);
    const ok = await stock.task(async () => {
      if (draft.id) return send('PUT', `/api/datasheets/${draft.id}`, { title, reference, components });
      const query = new URLSearchParams([['title', title], ['reference', reference], ...components.map((c) => ['component', c])]);
      const res = await request(`/api/datasheets?${query}`, { method: 'POST', body: file!, headers: { 'content-type': 'application/pdf' } });
      const { created } = (await res.json()) as { created: boolean };
      if (!created) panels.notify('Este PDF já estava na biblioteca. Só as ligações com as peças foram acrescentadas.');
    });
    setBusy(false);
    if (ok) onClose();
  };

  return (
    <Dialog title={draft.id ? 'Editar datasheet' : 'Enviar datasheet'} onClose={onClose} className="sheet form">
      <form onSubmit={(e) => void submit(e)} noValidate>
        <div className="dialog-body fields">
          {!draft.id && (
            <div className="wide row">
              <FileButton label={file ? 'Trocar arquivo' : 'Escolher PDF'} accept=".pdf,application/pdf" disabled={busy} onFiles={([f]) => choose(f!)} />
              <span className="muted">{file ? `${file.name}, ${fileSize(file.size)}` : 'Até 50 MB.'}</span>
            </div>
          )}
          <label className="wide"><span>Título</span><input value={title} autoComplete="off" onChange={(e) => setTitle(e.target.value)} /></label>
          <label className="wide"><span>Referência <small>opcional</small></span><input value={reference} autoComplete="off" onChange={(e) => setReference(e.target.value)} /></label>
          <fieldset className="wide">
            <legend>Peças ligadas a este datasheet</legend>
            <PartPicker value={components} onChange={setComponents} />
          </fieldset>
        </div>
        {error && <div className="notice bad" role="alert"><p>{error}</p></div>}
        <ServerError />
        <footer className="dialog-foot">
          <button type="submit" className="primary" disabled={busy}>{busy ? 'Enviando…' : draft.id ? 'Salvar' : 'Enviar'}</button>
        </footer>
      </form>
    </Dialog>
  );
}
