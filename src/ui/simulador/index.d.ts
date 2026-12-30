export interface Simulacao {
  titulo: string;
  /** HTML simples (itálico e subscrito), escrito neste repositório. */
  descricao: string;
  /** Monta em `el` e devolve a função que encerra. */
  montar(el: HTMLElement): () => void;
}
export function simulacoes(id: string): Simulacao[];
