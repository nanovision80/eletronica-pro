import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import type { ProjectDetail } from '../domain/api';
import { describe, type Component } from '../domain/component';
import type { Row } from '../domain/review';
import { toMarkdown } from '../io/markdown';
import type { LineResult } from '../projects/match';
import { DatasheetForm, type DatasheetDraft } from './DatasheetForm';
import { copyText, Dialog, download, today } from './parts';
import { BuildDialog, ChooseDialog, ImportProjects } from './projectDialogs';
import { Review } from './Review';
import { useStock } from './store';

type Panel =
  | { kind: 'batch' }
  | { kind: 'markdown' }
  | { kind: 'import'; rows: Row[] }
  | { kind: 'projects'; files: File[] }
  | { kind: 'choose'; project: string; line: LineResult }
  | { kind: 'build'; project: ProjectDetail }
  | { kind: 'datasheet'; draft: DatasheetDraft };

interface Panels {
  open: (panel: Panel) => void;
  isOpen: boolean;
  remove: (item: Component) => Promise<boolean>;
  /** Aviso curto no pé da tela, com um "Desfazer" opcional. */
  notify: (text: string, undo?: () => Promise<boolean>) => void;
}
const PanelContext = createContext<Panels | null>(null);
export const usePanels = () => useContext(PanelContext)!;

function MarkdownDialog({ onClose }: { onClose: () => void }) {
  const { items } = useStock();
  const text = useMemo(() => toMarkdown(items), [items]);
  const [status, setStatus] = useState('');
  const area = useRef<HTMLTextAreaElement>(null);
  const copy = async () => {
    setStatus((await copyText(text, area.current!)) ? 'Copiado.' : 'O navegador bloqueou a cópia. O texto está selecionado: copie por ele.');
  };
  return (
    <Dialog title="Exportar em Markdown" onClose={onClose} className="sheet">
      <div className="dialog-body">
        <p className="muted">Catálogo completo, sem considerar a busca ou os filtros. Cole no Claude Code para desenvolver projetos.</p>
        <textarea ref={area} className="mono" rows={18} readOnly value={text} aria-label="Conteúdo em Markdown" />
      </div>
      <footer className="dialog-foot">
        <span role="status" className="hint">{status}</span>
        <button type="button" onClick={() => download(`estoque-${today()}.md`, text, 'text/markdown')}>Baixar .md</button>
        <button type="button" className="primary" autoFocus onClick={() => void copy()}>Copiar</button>
      </footer>
    </Dialog>
  );
}

export function PanelProvider({ children }: { children: ReactNode }) {
  const stock = useStock();
  const [panel, setPanel] = useState<Panel | null>(null);
  const [toast, setToast] = useState<{ text: string; undo?: (() => Promise<boolean>) | undefined } | null>(null);
  const timer = useRef(0);
  const close = () => setPanel(null);

  const notify = useCallback((text: string, undo?: () => Promise<boolean>) => {
    setToast({ text, undo });
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setToast(null), 10_000);
  }, []);

  const value = useMemo<Panels>(
    () => ({
      notify,
      open: setPanel,
      isOpen: panel !== null,
      async remove(item) {
        const ok = await stock.remove(item.id);
        if (ok) notify(`${describe(item)} excluído.`, () => stock.restore(item.id));
        return ok;
      },
    }),
    [panel, stock, notify],
  );

  const { items } = stock;
  return (
    <PanelContext value={value}>
      {children}
      {toast && (
        <div className="toast" role="status">
          <span>{toast.text}</span>
          {toast.undo && <button type="button" onClick={async () => { if (await toast.undo!()) setToast(null); }}>Desfazer</button>}
        </div>
      )}
      {panel?.kind === 'batch' && <Review title="Cadastrar em lote" stock={items} onSave={(rows) => stock.commit(rows, 'cadastro')} onClose={close} />}
      {panel?.kind === 'import' && (
        <Review title="Conferir importação" initialRows={panel.rows} stock={items} onSave={(rows) => stock.commit(rows, 'importação')} onClose={close} />
      )}
      {panel?.kind === 'projects' && <ImportProjects files={panel.files} onClose={close} />}
      {panel?.kind === 'choose' && <ChooseDialog project={panel.project} line={panel.line} onClose={close} />}
      {panel?.kind === 'build' && <BuildDialog project={panel.project} onClose={close} />}
      {panel?.kind === 'datasheet' && <DatasheetForm draft={panel.draft} onClose={close} />}
      {panel?.kind === 'markdown' && <MarkdownDialog onClose={close} />}
    </PanelContext>
  );
}
