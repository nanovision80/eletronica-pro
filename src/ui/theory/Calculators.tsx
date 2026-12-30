import { useId, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { LED_COLORS, ledResistor, ohm, type OhmKey } from '../../domain/calc';
import { describe } from '../../domain/component';
import { BAND_NAMES, colorBands, explainBands, readBands, smdCode, type Band } from '../../domain/marks';
import { plural } from '../../domain/text';
import { formatValue, parseField, sameValue, type Unit } from '../../domain/units';
import { BAND } from '../colors';
import { Bands } from '../MarkingView';
import { Axial } from '../Part';
import { useStock } from '../store';
import { rich } from './markup';

const show = (v: number, unit: Unit) => formatValue(Number(v.toPrecision(3)), unit);
const read = (text: string, unit: Unit): number | undefined => {
  const r = parseField(text, unit);
  // "1.000" pode ser mil ou um: vale a leitura mais provável, mostrada ao lado do campo.
  return r.kind === 'ok' ? r.base : r.kind === 'ambiguous' ? r.options[0]!.base : undefined;
};

/** Resistores do estoque com o valor pedido. */
function InStock({ ohms }: { ohms: number }) {
  const own = useStock().items.filter((c) => {
    const r = c.specs.resistencia;
    return c.type === 'resistor' && c.quantity > 0 && typeof r === 'object' && r.max === undefined && sameValue(r.base, ohms);
  });
  const value = formatValue(ohms, 'Ω');
  if (!own.length) return <p className="muted">Nenhum resistor de {value} no seu estoque.</p>;
  const n = own.reduce((sum, c) => sum + c.quantity, 0);
  return <p>Você tem {plural(n, 'resistor', 'resistores')} de {value}: <Link to={own.length === 1 ? `/estoque/${own[0]!.id}` : `/estoque?tipo=resistor&q=${encodeURIComponent(`resistencia:${value.replace(' ', '')}`)}`}>{own.length === 1 ? describe(own[0]!) : 'ver no estoque'}</Link></p>;
}

function Field({ label, value, onChange, placeholder, hint, bad }: { label: ReactNode; value: string; onChange: (v: string) => void; placeholder: string; hint?: string; bad?: boolean }) {
  const id = useId();
  return (
    <label className="stack">
      <span>{label}</span>
      <input value={value} placeholder={placeholder} inputMode="text" autoComplete="off" spellCheck={false} aria-invalid={bad || undefined} aria-describedby={hint ? id : undefined} onChange={(e) => onChange(e.target.value)} />
      {hint && <small id={id} className={bad ? 'warn-text' : ''}>{hint}</small>}
    </label>
  );
}

const DIGITS = BAND_NAMES.slice(0, 10);
const TOLERANCES: [number, Band][] = [[10, 'prata'], [5, 'ouro'], [2, 'vermelho'], [1, 'marrom'], [0.5, 'verde'], [0.25, 'azul'], [0.1, 'violeta'], [0.05, 'cinza']];
const pct = (t: number) => `±${t.toLocaleString('pt-BR')}%`;

export function ColorCode() {
  const [text, setText] = useState('4k7');
  const [bands, setBands] = useState<Band[]>(['amarelo', 'violeta', 'vermelho', 'ouro']);
  const tolerance = TOLERANCES.find(([, b]) => b === bands.at(-1))?.[0] ?? 5;
  const typed = read(text, 'Ω');
  const typedBands = typed === undefined ? null : colorBands(typed, tolerance);
  const change = (value: string, t: number) => {
    setText(value);
    const v = read(value, 'Ω');
    const next = v === undefined ? null : colorBands(v, t);
    if (next && next.length > 1) setBands(next);
    else setBands((b) => [...b.slice(0, -1), TOLERANCES.find(([x]) => x === t)![1]]);
  };
  const pick = (next: Band[]) => {
    setBands(next);
    const r = readBands(next);
    setText(r ? formatValue(r.ohms, 'Ω') : '');
  };
  const five = bands.length === 5;
  const result = readBands(bands);
  const wrong = text.trim() !== '' && (!typedBands || typedBands.length === 1);
  const code = result && smdCode(result.ohms, result.tolerance);
  return (
    <section className="card calc" aria-label="Código de cores">
      <h2>Código de cores</h2>
      <span className="pic resistor"><Axial bands={bands} /></span>
      <p className="answer" aria-live="polite">{result ? <><strong>{formatValue(result.ohms, 'Ω')}</strong> {pct(result.tolerance)}</> : 'Esta combinação não existe'}</p>
      <div className="calc-fields two">
        <Field label="Valor" value={text} onChange={(v) => change(v, tolerance)} placeholder="4k7" bad={wrong} {...(wrong ? { hint: typed === 0 ? 'O de 0 Ω tem uma única faixa preta' : typed === undefined ? 'Exemplos: 220, 4k7, 1M' : 'Este valor não tem código de cores' } : {})} />
        <label className="stack"><span>Tolerância</span>
          <select value={tolerance} onChange={(e) => change(text, Number(e.target.value))}>{TOLERANCES.map(([t]) => <option key={t} value={t}>{pct(t)}</option>)}</select>
        </label>
      </div>
      <fieldset className="band-picks">
        <legend>Ou escolha as cores da peça</legend>
        <div className="row">
          {[4, 5].map((n) => (
            <button key={n} type="button" className="chip" aria-pressed={bands.length === n} onClick={() => {
              if (n === bands.length) return;
              // Ao trocar o número de faixas, o valor continua o mesmo sempre que possível.
              pick(n === 5 ? [bands[0]!, bands[1]!, 'preto', lower(bands[2]!), bands[3]!] : [bands[0]!, bands[1]!, bands[2] === 'preto' ? raise(bands[3]!) : bands[3]!, bands[4]!]);
            }}>{n} faixas</button>
          ))}
        </div>
        <div className="picks">
          {bands.map((b, i) => {
            const last = i === bands.length - 1, mult = i === bands.length - 2;
            const options = last ? TOLERANCES.map(([, x]) => x) : mult ? BAND_NAMES : i === 0 ? DIGITS.slice(1) : DIGITS;
            return (
              <label key={`${five}${i}`} className="pick">
                <span className="swatch" style={{ background: BAND[b] }} />
                <select value={b} aria-label={`Faixa ${i + 1}, ${last ? 'tolerância' : mult ? 'multiplicador' : 'algarismo'}`} onChange={(e) => pick(bands.map((x, k) => (k === i ? (e.target.value as Band) : x)))}>
                  {options.map((x) => <option key={x}>{x}</option>)}
                </select>
              </label>
            );
          })}
        </div>
      </fieldset>
      {result && <Bands bands={explainBands(bands, false)} />}
      {code && <p>No SMD, o mesmo valor vem impresso como <code>{code}</code>.</p>}
      {result && <InStock ohms={result.ohms} />}
    </section>
  );
}
const SCALE: Band[] = ['prata', 'ouro', ...DIGITS];
const lower = (b: Band) => SCALE[Math.max(0, SCALE.indexOf(b) - 1)]!;
const raise = (b: Band) => SCALE[Math.min(SCALE.length - 1, SCALE.indexOf(b) + 1)]!;

const OHM: [OhmKey, string, Unit, string][] = [['V', 'Tensão (V)', 'V', '5'], ['I', 'Corrente (I)', 'A', '20mA'], ['R', 'Resistência (R)', 'Ω', '250'], ['P', 'Potência (P)', 'W', '100mW']];

export function Ohm() {
  const [text, setText] = useState<Record<OhmKey, string>>({ V: '5', I: '', R: '1k', P: '' });
  /** As duas grandezas digitadas por último; as outras duas são calculadas. */
  const [given, setGiven] = useState<OhmKey[]>(['V', 'R']);
  const known = Object.fromEntries(given.map((k) => [k, read(text[k], OHM.find((o) => o[0] === k)![2])]).filter(([, v]) => v !== undefined)) as Partial<Record<OhmKey, number>>;
  const all = ohm(known);
  return (
    <section className="card calc" aria-label="Lei de Ohm">
      <h2>Lei de Ohm</h2>
      <p className="muted">Digite duas grandezas; as outras duas são calculadas.</p>
      <div className="calc-fields two">
        {OHM.map(([k, label, unit, example]) => {
          const mine = given.includes(k);
          const bad = mine && text[k].trim() !== '' && !((read(text[k], unit) ?? 0) > 0);
          return (
            <Field key={k} label={label} placeholder={example} bad={bad} value={mine ? text[k] : all ? show(all[k], unit) : ''} hint={bad ? `Exemplo: ${example}` : mine ? 'digitada' : 'calculada'}
              onChange={(v) => {
                setText((t) => ({ ...t, [k]: v }));
                if (!mine) {
                  // A que sai volta a ser calculada; a outra digitada fica.
                  setGiven((g) => [g[1]!, k]);
                }
              }} />
          );
        })}
      </div>
      {all && <p>{rich('V = R · I  e  P = V · I')}. Use um resistor de pelo menos <strong>{show(all.P * 2, 'W')}</strong>, o dobro da potência calculada.</p>}
    </section>
  );
}

export function LedResistor() {
  const [supply, setSupply] = useState('5');
  const [color, setColor] = useState('vermelho');
  const [forward, setForward] = useState('2');
  const [current, setCurrent] = useState('10mA');
  const [count, setCount] = useState('1');
  const v = read(supply, 'V'), vf = read(forward, 'V');
  // Aqui um número sem unidade é em miliampères, como nos datasheets de LED.
  const i = read(/^[\d.,\s]+$/.test(current) ? `${current.trim()}mA` : current, 'A');
  const n = /^\d{1,3}$/.test(count.trim()) ? Number(count) : 0;
  const complete = v !== undefined && vf !== undefined && i !== undefined && n > 0;
  const r = complete ? ledResistor(v, vf, i, n) : null;
  return (
    <section className="card calc" aria-label="Resistor para LED">
      <h2>Resistor para LED</h2>
      <div className="calc-fields two">
        <Field label="Tensão da fonte" value={supply} onChange={setSupply} placeholder="5V" bad={v === undefined} />
        <Field label="LEDs em série" value={count} onChange={setCount} placeholder="1" bad={n < 1} />
        <label className="stack"><span>Cor</span>
          <select value={color} onChange={(e) => {
            setColor(e.target.value);
            const typical = LED_COLORS.find(([c]) => c === e.target.value);
            if (typical) setForward(String(typical[1]).replace('.', ','));
          }}>{LED_COLORS.map(([c]) => <option key={c}>{c}</option>)}<option value="">outra</option></select>
        </label>
        <Field label={<>Queda de cada LED ({rich('V_F')})</>} value={forward} onChange={(t) => { setForward(t); setColor(''); }} placeholder="2V" bad={vf === undefined} />
        <Field label="Corrente desejada" value={current} onChange={setCurrent} placeholder="10mA" bad={i === undefined} />
      </div>
      <div aria-live="polite" className="stack">
        {r ? (
          <>
            <p className="answer"><strong>{formatValue(r.resistor, 'Ω')}</strong> {r.rating ? `de ${r.rating}` : ''}</p>
            <p>Conta exata: {show(r.exact, 'Ω')}. Com o valor comercial, passam {show(r.current, 'A')}, e o resistor dissipa {show(r.power, 'W')}.</p>
            {!r.rating && <p className="warn-text">Passa de 5 W com folga. Para esta corrente, prefira uma fonte de corrente constante.</p>}
            {r.current > 0.02 + 1e-9 && <p className="warn-text">LEDs comuns de 5 mm aceitam até 20 mA contínuos.</p>}
          </>
        ) : <p className="warn-text">{complete && v > 0 && vf > 0 && i > 0 ? `A fonte precisa passar de ${show(vf * n, 'V')}, a soma das quedas dos LEDs.` : 'Preencha todos os campos com valores maiores que zero.'}</p>}
      </div>
      {r && <InStock ohms={r.resistor} />}
    </section>
  );
}
