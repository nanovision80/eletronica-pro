import { BAND } from './colors';
import type { Marking as Data } from './marks';
import { rich } from './theory/markup';

export const Bands = ({ bands }: { bands: NonNullable<Data['bands']> }) => (
  <ul className="bands">
    {bands.map((b, i) => <li key={i}><span className="swatch" style={{ background: BAND[b.band] }} /><strong>{b.band}</strong><span>{b.meaning}</span></li>)}
  </ul>
);

export const Marking = ({ data }: { data: Data }) => (
  <>
    {data.bands && <Bands bands={data.bands} />}
    {data.lines.map((l) => <p key={l}>{rich(l)}</p>)}
  </>
);
