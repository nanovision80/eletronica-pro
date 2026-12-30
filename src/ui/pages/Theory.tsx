import { useEffect, useMemo, useRef } from 'react';
import { Link, useParams } from 'react-router';
import { isType, TYPES, typeDef } from '../../domain/catalog';
import { plural } from '../../domain/text';
import { BRIEFS } from '../../domain/theory';
import { TypePicture } from '../Part';
import { PageHead } from '../parts';
import { simulacoes, type Simulacao } from '../simulador';
import { useStock } from '../store';
import { ARTICLES } from '../theory/articles';
import { ColorCode, LedResistor, Ohm } from '../theory/Calculators';
import { Formulas, rich } from '../theory/markup';

function useTitle(title: string) {
  useEffect(() => {
    const before = document.title;
    document.title = `${title} - EletrônicaPro`;
    return () => { document.title = before; };
  }, [title]);
}

export function TheoryIndex() {
  useTitle('Teoria');
  return (
    <>
      <PageHead icon="cap" title="Teoria" sub="Como cada peça funciona, com simulações e calculadoras." />
      <section className="lessons" aria-label="Componentes">
        {TYPES.filter((t) => BRIEFS[t.id]).map((t) => (
          <Link key={t.id} className="lesson" to={`/teoria/${t.id}`}>
            <TypePicture type={t.id} />
            <span><strong>{t.label}</strong>{BRIEFS[t.id]!.summary}</span>
          </Link>
        ))}
      </section>
      <h2 className="group-title" id="calculadoras">Calculadoras</h2>
      <div className="calcs"><ColorCode /><div className="stack loose"><Ohm /><LedResistor /></div></div>
    </>
  );
}

function Simulation({ sim }: { sim: Simulacao }) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => sim.montar(host.current!), [sim]);
  return (
    <section className="card sim">
      <h2>{sim.titulo}</h2>
      <p className="intro" dangerouslySetInnerHTML={{ __html: sim.descricao }} />
      <p className="swipe">Deslize o desenho para os lados para ver tudo.</p>
      <div ref={host} className="sim-layout" />
    </section>
  );
}

const List = ({ title, items }: { title: string; items: string[] }) => (
  <section className="card">
    <h2>{title}</h2>
    <ul className="plain">{items.map((t) => <li key={t}>{rich(t)}</li>)}</ul>
  </section>
);

export function TheoryArticle() {
  const { tipo = '' } = useParams();
  const { items } = useStock();
  const type = isType(tipo) ? tipo : null;
  const article = type && ARTICLES[type];
  const brief = type && BRIEFS[type];
  const label = type ? typeDef(type).label : '';
  useTitle(label || 'Teoria');
  const sims = useMemo(() => (article ? article.sims.flatMap(simulacoes) : []), [article]);
  if (!type || !article || !brief) {
    return (
      <div className="empty">
        <h1>Ainda não há texto para este tipo</h1>
        <Link className="button" to="/teoria">Ver os temas disponíveis</Link>
      </div>
    );
  }
  const own = items.filter((c) => c.type === type).length;
  return (
    <>
      <p className="crumb"><Link to="/teoria">Teoria</Link></p>
      <PageHead icon="cap" title={label}>
        {own > 0 && <Link className="button" to={`/estoque?tipo=${type}`}>{plural(own, 'item', 'itens')} no estoque</Link>}
      </PageHead>
      <section className="card lead">
        <TypePicture type={type} />
        <div className="stack loose">
          <p className="big">{brief.summary}</p>
          <Formulas items={[brief.formula, ...article.formulas]} />
        </div>
      </section>
      <div className="article">
        {sims.map((s) => <Simulation key={s.titulo} sim={s} />)}
        <div className="flow">
          <section className="card prose">
            <h2>Como funciona</h2>
            {article.how.map((p) => <p key={p}>{rich(p)}</p>)}
          </section>
          <List title="Como identificar" items={article.identify} />
          <List title="Cuidados" items={article.care} />
          <List title="Com outras peças" items={article.together} />
          <List title="Usos comuns" items={article.uses} />
          {article.table && (
            <section className="card">
              <h2>Comparação</h2>
              <div className="scroll">
                <table className="compare">
                  <thead><tr>{article.table.head.map((h, i) => <th key={i} scope="col">{h}</th>)}</tr></thead>
                  <tbody>{article.table.rows.map((r) => <tr key={r[0]}>{r.map((v, i) => (i ? <td key={i}>{rich(v)}</td> : <th key={i} scope="row">{v}</th>))}</tr>)}</tbody>
                </table>
              </div>
            </section>
          )}
        </div>
        {type === 'resistor' && <div className="calcs"><ColorCode /><Ohm /></div>}
        {type === 'led' && <div className="calcs"><LedResistor /></div>}
        <p className="muted credit">Simulações e textos adaptados de <a href="https://github.com/FrankG65/electronic-components" target="_blank" rel="noopener noreferrer">electronic-components</a>, de FrankG65 (licença MIT).</p>
      </div>
    </>
  );
}
