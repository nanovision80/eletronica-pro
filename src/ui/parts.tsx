import { useEffect, useRef, type ReactNode } from 'react';
import { describe, type Component } from '../domain/component';
import { useStock } from './store';

export function Dialog({ title, onClose, children, className = '' }: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    if (!el.open) el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={className}
      aria-label={title}
      onCancel={(e) => {
        if (e.target !== ref.current) return;
        e.preventDefault();
        onClose();
      }}
    >
      <header className="dialog-head">
        <h2>{title}</h2>
        <button type="button" className="icon" aria-label="Fechar" onClick={onClose}>✕</button>
      </header>
      {children}
    </dialog>
  );
}

/** Botão que abre a escolha de arquivos do aparelho. */
export function FileButton({ label, accept, onFiles, disabled, multiple, className }: {
  label: string;
  accept: string;
  onFiles: (files: File[]) => void;
  disabled?: boolean;
  multiple?: boolean;
  className?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <input ref={input} type="file" hidden accept={accept} multiple={multiple} aria-label={label}
        onChange={(e) => { const files = [...(e.target.files ?? [])]; if (files.length) onFiles(files); e.target.value = ''; }} />
      <button type="button" className={className} disabled={disabled} onClick={() => input.current?.click()}>{label}</button>
    </>
  );
}

export const fileSize = (n: number) => (n < 1024 * 1024 ? `${Math.ceil(n / 1024)} kB` : `${(n / 1024 / 1024).toFixed(1).replace('.', ',')} MB`);

export function download(name: string, content: string | Blob, mime = 'application/octet-stream') {
  const url = URL.createObjectURL(typeof content === 'string' ? new Blob([content], { type: `${mime};charset=utf-8` }) : content);
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Em http:// na rede local não há `navigator.clipboard`; copia então pela seleção do campo. */
export async function copyText(text: string, field: HTMLTextAreaElement): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    field.focus();
    field.select();
    return document.execCommand('copy');
  }
}

/** O erro do servidor aparece dentro da janela aberta, que cobre o aviso da página. */
export function ServerError() {
  const { error, clearError } = useStock();
  return error ? (
    <div className="notice bad" role="alert">
      <p>{error}</p>
      <button type="button" onClick={clearError}>Fechar aviso</button>
    </div>
  ) : null;
}

export function Quantity({ item }: { item: Component }) {
  const stock = useStock();
  const name = describe(item);
  const commit = (el: HTMLInputElement) => {
    const text = el.value.trim();
    if (/^\d{1,9}$/.test(text) && Number(text) !== item.quantity) void stock.count(item.id, Number(text), item.quantity);
    else el.value = String(item.quantity);
  };
  return (
    <span className="stepper">
      <button type="button" aria-label={`Diminuir ${name}`} disabled={item.quantity === 0} onClick={() => stock.adjust(item.id, -1)}>−</button>
      <input
        key={item.quantity}
        className="mono"
        inputMode="numeric"
        aria-label={`Quantidade de ${name}`}
        defaultValue={item.quantity}
        onFocus={(e) => e.target.select()}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'Escape') {
            e.currentTarget.value = String(item.quantity);
            e.currentTarget.blur();
          }
        }}
        onBlur={(e) => commit(e.target)}
      />
      <button type="button" aria-label={`Aumentar ${name}`} onClick={() => stock.adjust(item.id, 1)}>+</button>
    </span>
  );
}

export const today = () => {
  const d = new Date();
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
};

export const formatDate = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? 'data desconhecida' : d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
};
