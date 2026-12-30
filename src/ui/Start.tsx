import { Link } from 'react-router';
import { Icon } from './icons';
import { usePanels } from './panels';

/** O que aparece enquanto o estoque está vazio. */
export function Start() {
  const panels = usePanels();
  return (
    <div className="empty">
      <h2>Comece pelo que está mais à mão</h2>
      <p>Cadastre uma peça ou cole uma lista inteira. Se você já usava a versão 1, importe o backup dela.</p>
      <div className="row">
        <Link className="button primary" to="/estoque/novo"><Icon name="plus" />Cadastrar componente</Link>
        <button type="button" onClick={() => panels.open({ kind: 'batch' })}>Colar uma lista</button>
        <Link className="button" to="/dados">Importar backup</Link>
      </div>
    </div>
  );
}
