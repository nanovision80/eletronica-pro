import type { ReactNode } from 'react';
import type { ComponentType } from '../domain/catalog';
import type { Component } from '../domain/component';
import type { Band } from '../domain/marks';
import { BAND } from './colors';
import { drawing, drawingFor } from './drawings';
import { formOf, type Form } from './form';

const BODY = 'var(--part)';
const EDGE = 'var(--part-edge)';
const MARK = 'var(--part-mark)';

const Svg = ({ w, h, children }: { w: number; h: number; children: ReactNode }) => (
  <svg viewBox={`0 0 ${w} ${h}`} aria-hidden="true">{children}</svg>
);
const Leg = ({ d }: { d: string }) => <path d={d} fill="none" stroke="#a3acb4" strokeWidth="4" strokeLinecap="round" />;

/** Texto impresso, reduzido para caber na largura. */
function Mark({ x, y, width, max = 19, fill = MARK, children }: { x: number; y: number; width: number; max?: number; fill?: string; children: string }) {
  const s = children.length > 14 ? `${children.slice(0, 13)}…` : children;
  const size = Math.min(max, width / (Math.max(s.length, 1) * 0.62));
  return <text x={x} y={y + size * 0.35} fontSize={size} fill={fill} textAnchor="middle" className="part-text">{s}</text>;
}

export function Axial({ bands }: { bands: Band[] | null }) {
  const xs = !bands ? [] : bands.length === 1 ? [96] : bands.length === 5 ? [60, 78, 92, 106, 130] : [62, 84, 98, 128];
  return (
    <Svg w={200} h={70}>
      <Leg d="M4 35H196" />
      <path d="M48 35c0-16 8-21 20-21 9 0 10 5 18 5h28c8 0 9-5 18-5 12 0 20 5 20 21s-8 21-20 21c-9 0-10-5-18-5H86c-8 0-9 5-18 5-12 0-20-5-20-21z" fill={bands?.length === 5 ? '#8fc0d6' : '#e3c795'} />
      {bands?.map((b, i) => {
        const wide = xs[i]! < 76 || xs[i]! > 120;
        return <rect key={i} x={xs[i]} y={wide ? 15 : 19.500} width="8" height={wide ? 40 : 31} fill={BAND[b]} />;
      })}
      <path d="M53 27c2-7 8-9 15-9 8 0 10 5 18 5h28c8 0 10-5 18-5 7 0 13 2 15 9" stroke="#fff" strokeOpacity=".5" strokeWidth="3" fill="none" />
    </Svg>
  );
}

const Cement = ({ mark }: { mark: string }) => (
  <Svg w={200} h={70}>
    <Leg d="M4 35H196" />
    <rect x="34" y="12" width="132" height="46" rx="3" fill="#e9ebe6" /><rect x="34" y="12" width="132" height="8" rx="3" fill="#fff" />
    <Mark x={100} y={38} width={110} fill="#3a4247">{mark}</Mark>
  </Svg>
);

const Chip = ({ body, mark }: { body: string; mark?: string }) => (
  <Svg w={140} h={80}>
    <rect x="14" y="14" width="112" height="52" rx="4" fill="#c3cad0" />
    <rect x="36" y="14" width="68" height="52" fill={body} />
    <rect x="14" y="14" width="112" height="6" rx="3" fill="#fff" opacity=".35" />
    {mark && <Mark x={70} y={41} width={60} max={24} fill="#f4f6f7">{mark}</Mark>}
  </Svg>
);

const Can = ({ mark }: { mark: string }) => (
  <Svg w={110} h={130}>
    <Leg d="M42 92V126M68 92V118" />
    <rect x="20" y="10" width="70" height="86" rx="7" fill="#23407c" />
    <rect x="68" y="10" width="17" height="86" fill="#c9d3e6" />
    <path d="M72 30h9M72 50h9M72 70h9" stroke="#23407c" strokeWidth="3" />
    <rect x="24" y="14" width="6" height="78" rx="3" fill="#fff" opacity=".22" />
    <ellipse cx="55" cy="13" rx="33" ry="6" fill="#c3cad3" />
    <path d="M38 13h34M55 9v8" stroke="#8a939d" strokeWidth="1.600" />
    <g transform="rotate(-90 49 56)"><Mark x={49} y={56} width={70} max={15} fill="#fff">{mark}</Mark></g>
  </Svg>
);

const Drop = ({ color, mark, dark = '#4b2608' }: { color: string; mark: string; dark?: string }) => (
  <Svg w={110} h={120}>
    <Leg d="M42 60V116M68 60V116" />
    <ellipse cx="55" cy="40" rx="37" ry="32" fill={color} />
    <path d="M28 34q8-18 26-19" stroke="#fff" strokeOpacity=".5" strokeWidth="5" fill="none" strokeLinecap="round" />
    <Mark x={55} y={43} width={56} fill={dark}>{mark}</Mark>
  </Svg>
);

const Film = ({ mark }: { mark: string }) => (
  <Svg w={130} h={110}>
    <Leg d="M32 70V106M98 70V106" />
    <rect x="14" y="14" width="102" height="64" rx="6" fill="#b5342c" />
    <rect x="14" y="14" width="102" height="9" rx="4" fill="#fff" opacity=".25" />
    <Mark x={65} y={50} width={84} fill="#fff">{mark}</Mark>
  </Svg>
);

const Coil = ({ solenoid = false }: { solenoid?: boolean }) => (
  <Svg w={150} h={100}>
    <Leg d={solenoid ? 'M4 50H146' : 'M50 60V96M100 60V96'} />
    <rect x="28" y="24" width="94" height="46" rx="6" fill="#5b636a" />
    {Array.from({ length: 9 }, (_, i) => <rect key={i} x={34 + i * 9.5} y="16" width="7" height="62" rx="3.500" fill={i % 2 ? '#c8752e' : '#d98a43'} />)}
  </Svg>
);

const Diode = ({ glass, mark }: { glass: boolean; mark: string }) => (
  <Svg w={200} h={70}>
    <Leg d="M4 35H196" />
    <rect x="58" y="16" width="84" height="38" rx={glass ? 16 : 5} fill={glass ? '#d9772f' : BODY} />
    <rect x="60" y="19" width="80" height="6" rx="3" fill={glass ? '#fff' : EDGE} opacity={glass ? 0.4 : 1} />
    <rect x="121" y="16" width="11" height="38" fill={glass ? '#1b1b1b' : '#cfd5da'} />
    <Mark x={90} y={38} width={54} max={13} fill={glass ? '#3a1a06' : MARK}>{mark}</Mark>
  </Svg>
);

const Led = ({ color, rgb = false }: { color: string; rgb?: boolean }) => (
  <Svg w={100} h={140}>
    <Leg d={rgb ? 'M29 86V126M43 86V136M57 86V126M71 86V120' : 'M40 86V136M60 86V124'} />
    <path d="M22 44a28 28 0 0 1 56 0v40H22z" fill={color} />
    <rect x="17" y="80" width="66" height="10" rx="3" fill={color} />
    <rect x="17" y="80" width="66" height="10" rx="3" opacity=".18" />
    {rgb
      ? <><circle cx="40" cy="58" r="7" fill="#e23b35" /><circle cx="60" cy="58" r="7" fill="#2f6fe0" /><circle cx="50" cy="72" r="7" fill="#2fa84f" /></>
      : <path d="M38 84V62l10-6v28M62 84V58l-9-4" stroke="#fff" strokeOpacity=".6" strokeWidth="4" fill="none" />}
    <path d="M31 48a19 19 0 0 1 13-19" stroke="#fff" strokeOpacity=".8" strokeWidth="5" fill="none" strokeLinecap="round" />
  </Svg>
);

const LedChip = ({ color }: { color: string }) => (
  <Svg w={140} h={80}>
    <rect x="16" y="14" width="108" height="52" rx="4" fill="#dfe4e8" />
    <rect x="16" y="14" width="18" height="52" fill="#c9a227" /><rect x="106" y="14" width="18" height="52" fill="#c9a227" />
    <circle cx="70" cy="40" r="20" fill={color} /><circle cx="64" cy="34" r="5" fill="#fff" opacity=".7" />
  </Svg>
);

function To92({ mark }: { mark: string }) {
  return (
    <Svg w={110} h={130}>
      <Leg d="M40 70L32 126M55 70V126M70 70L78 126" />
      <path d="M24 20q31-18 62 0v56H24z" fill={EDGE} />
      <rect x="24" y="24" width="62" height="52" fill={BODY} />
      <Mark x={55} y={48} width={54} max={16}>{mark}</Mark>
    </Svg>
  );
}
const To220 = ({ mark }: { mark: string }) => (
  <Svg w={120} h={140}>
    <Leg d="M40 92V136M60 92V136M80 92V136" />
    <rect x="22" y="4" width="76" height="40" rx="3" fill="#b9c1c8" /><circle cx="60" cy="21" r="9" fill="#7f8890" />
    <rect x="20" y="38" width="80" height="60" rx="3" fill={BODY} /><rect x="20" y="38" width="80" height="7" fill={EDGE} />
    <Mark x={60} y={70} width={72} max={16}>{mark}</Mark>
  </Svg>
);
const Sot = ({ mark, tab }: { mark: string; tab: boolean }) => (
  <Svg w={130} h={110}>
    {tab ? <rect x="38" y="6" width="54" height="24" fill="#a9b2ba" /> : <rect x="58" y="6" width="14" height="24" fill="#a9b2ba" />}
    {(tab ? [28, 58, 88] : [32, 84]).map((x) => <rect key={x} x={x} y="80" width="14" height="24" fill="#a9b2ba" />)}
    <rect x="14" y="26" width="102" height="58" rx="4" fill={BODY} /><rect x="14" y="26" width="102" height="7" rx="3" fill={EDGE} />
    <Mark x={65} y={58} width={78} max={18}>{mark}</Mark>
  </Svg>
);

function Ic({ mark, pins, quad }: { mark: string; pins: number; quad: boolean }) {
  const side = Math.min(14, Math.max(2, quad ? Math.round(pins / 4) : Math.round(pins / 2)));
  if (quad) {
    const at = Array.from({ length: Math.min(side, 10) }, (_, i) => 26 + (i * 78) / Math.max(1, Math.min(side, 10) - 1));
    return (
      <Svg w={130} h={130}>
        {at.map((p) => (
          <g key={p} fill="#a9b2ba">
            <rect x={p - 2.5} y="6" width="5" height="16" /><rect x={p - 2.5} y="108" width="5" height="16" />
            <rect x="6" y={p - 2.5} width="16" height="5" /><rect x="108" y={p - 2.5} width="16" height="5" />
          </g>
        ))}
        <rect x="17" y="17" width="96" height="96" rx="4" fill={BODY} /><circle cx="29" cy="29" r="4" fill={EDGE} />
        <Mark x={65} y={66} width={84} max={18}>{mark}</Mark>
      </Svg>
    );
  }
  const w = 30 + side * 30;
  return (
    <Svg w={w} h={110}>
      {Array.from({ length: side }, (_, i) => (
        <g key={i} fill="#a9b2ba"><rect x={24.5 + i * 30} y="8" width="11" height="22" rx="2" /><rect x={24.5 + i * 30} y="80" width="11" height="22" rx="2" /></g>
      ))}
      <rect x="10" y="22" width={w - 20} height="66" rx="4" fill={BODY} /><rect x="10" y="22" width={w - 20} height="8" rx="4" fill={EDGE} />
      <path d="M10 46a9 9 0 0 1 0 18z" fill={EDGE} /><circle cx="26" cy="77" r="4" fill={EDGE} />
      <Mark x={w / 2 + 4} y={57} width={w - 50} max={21}>{mark}</Mark>
    </Svg>
  );
}

const Knob = ({ shaft }: { shaft: string }) => (
  <Svg w={120} h={130}>
    <Leg d="M38 94V126M60 94V126M82 94V126" />
    <circle cx="60" cy="54" r="46" fill="#8d979f" /><circle cx="60" cy="54" r="38" fill="#b7c0c7" />
    <circle cx="60" cy="54" r="17" fill={shaft} /><path d="M60 38v14" stroke="#fff" strokeWidth="4" strokeLinecap="round" />
  </Svg>
);
const Trimmer = ({ mark }: { mark: string }) => (
  <Svg w={120} h={120}>
    <Leg d="M36 92V116M60 92V116M84 92V116" />
    <rect x="14" y="10" width="92" height="84" rx="5" fill="#2f64b8" /><circle cx="60" cy="42" r="21" fill="#e9edf0" />
    <path d="M46 42h28M60 28v28" stroke="#6c7780" strokeWidth="6" /><Mark x={60} y={80} width={70} max={16} fill="#fff">{mark}</Mark>
  </Svg>
);

const Fader = () => (
  <Svg w={180} h={80}>
    <Leg d="M24 56V76M156 56V76" />
    <rect x="8" y="20" width="164" height="40" rx="4" fill="#a3acb4" /><rect x="22" y="36" width="136" height="7" rx="3" fill="#1b1f22" />
    <rect x="96" y="8" width="26" height="60" rx="4" fill={BODY} /><path d="M109 12v52" stroke="#fff" strokeWidth="3" />
  </Svg>
);

const Tact = ({ color }: { color: string }) => (
  <Svg w={120} h={110}>
    <path d="M8 34h14M8 76h14M98 34h14M98 76h14" stroke="#a3acb4" strokeWidth="8" />
    <rect x="20" y="15" width="80" height="80" rx="6" fill="#aab3ba" /><rect x="26" y="21" width="68" height="68" rx="4" fill={BODY} />
    <circle cx="60" cy="55" r="22" fill={color} /><path d="M46 48a17 17 0 0 1 12-10" stroke="#fff" strokeOpacity=".6" strokeWidth="4" fill="none" strokeLinecap="round" />
  </Svg>
);
const Toggle = () => (
  <Svg w={110} h={130}>
    <Leg d="M36 100V126M55 100V126M74 100V126" />
    <path d="M55 52L78 12" stroke="#cfd6db" strokeWidth="13" strokeLinecap="round" /><rect x="38" y="44" width="34" height="20" rx="3" fill="#97a1a9" />
    <rect x="18" y="62" width="74" height="42" rx="4" fill="#2f64b8" />
  </Svg>
);
const Rocker = () => (
  <Svg w={130} h={100}>
    <rect x="10" y="12" width="110" height="76" rx="8" fill={BODY} /><path d="M22 24h43v52H22z" fill="#c8201f" /><path d="M65 24h43v52H65z" fill="#9c1817" />
    <path d="M43 40v20" stroke="#fff" strokeWidth="5" /><circle cx="87" cy="50" r="9" fill="none" stroke="#fff" strokeWidth="4" />
  </Svg>
);
const DipSwitch = () => (
  <Svg w={150} h={100}>
    <rect x="10" y="12" width="130" height="76" rx="4" fill="#c2302b" />
    {[24, 53, 82, 111].map((x, i) => <g key={x}><rect x={x} y="26" width="16" height="46" fill="#f3f5f6" /><rect x={x + 2} y={i % 2 ? 50 : 28} width="12" height="20" fill="#59636b" /></g>)}
  </Svg>
);
const LimitSwitch = () => (
  <Svg w={150} h={110}>
    <Leg d="M34 84V106M75 84V106M116 84V106" /><rect x="14" y="36" width="122" height="52" rx="4" fill={BODY} />
    <circle cx="32" cy="62" r="6" fill="var(--pic)" /><circle cx="118" cy="62" r="6" fill="var(--pic)" /><path d="M24 34L128 14" stroke="#b9c1c8" strokeWidth="6" strokeLinecap="round" />
  </Svg>
);
const Relay = ({ mark }: { mark: string }) => (
  <Svg w={140} h={120}>
    <Leg d="M34 88V114M56 88V114M84 88V114M106 88V114" />
    <rect x="14" y="12" width="112" height="80" rx="4" fill="#2668c4" /><rect x="14" y="12" width="112" height="9" rx="4" fill="#fff" opacity=".25" />
    <Mark x={70} y={54} width={94} max={22} fill="#fff">{mark}</Mark>
  </Svg>
);
const Crystal = ({ mark, tube }: { mark: string; tube: boolean }) => (
  <Svg w={120} h={110}>
    <Leg d={tube ? 'M54 66V106M66 66V106' : 'M44 70V106M76 70V106'} />
    {tube ? <><rect x="42" y="8" width="36" height="66" rx="8" fill="#c5ccd2" /><rect x="47" y="13" width="7" height="54" rx="3" fill="#eef1f3" /></> : (
      <><rect x="14" y="20" width="92" height="54" rx="25" fill="#b4bdc4" /><rect x="21" y="26" width="78" height="42" rx="20" fill="#dfe4e8" /><rect x="10" y="66" width="100" height="9" rx="4" fill="#939da5" />
        <Mark x={60} y={47} width={62} max={15} fill="#424b53">{mark}</Mark></>
    )}
  </Svg>
);
const Terminal = () => (
  <Svg w={130} h={100}>
    <Leg d="M42 78V96M88 78V96" /><rect x="14" y="14" width="102" height="66" rx="4" fill="#2f9a56" />
    {[42, 88].map((x) => <g key={x}><circle cx={x} cy="34" r="13" fill="#cbd2d7" /><path d={`M${x - 8} 40l16-12`} stroke="#6c7780" strokeWidth="4" /><rect x={x - 13} y="54" width="26" height="20" fill="#14532d" /></g>)}
  </Svg>
);
const Header = ({ female }: { female: boolean }) => (
  <Svg w={170} h={90}>
    {[20, 46, 72, 98, 124, 150].map((x) => (
      <g key={x}>
        {!female && <rect x={x - 3} y="6" width="6" height="78" fill="#d2ab3a" />}
        {female && <rect x={x - 3} y="60" width="6" height="26" fill="#d2ab3a" />}
        <rect x={x - 12} y={female ? 14 : 36} width="24" height={female ? 50 : 24} rx="3" fill={BODY} />
        {female && <rect x={x - 5} y="20" width="10" height="12" fill={EDGE} />}
      </g>
    ))}
  </Svg>
);
const Jack = () => (
  <Svg w={140} h={100}>
    <Leg d="M96 74V96M120 74V96" /><rect x="58" y="16" width="72" height="62" rx="4" fill={BODY} /><rect x="12" y="24" width="50" height="46" rx="6" fill={EDGE} />
    <ellipse cx="14" cy="47" rx="8" ry="21" fill="#97a1a9" /><circle cx="14" cy="47" r="4" fill="#e9edf0" />
  </Svg>
);
const Usb = () => (
  <Svg w={130} h={90}>
    <rect x="12" y="14" width="106" height="58" rx="5" fill="#b9c1c8" /><rect x="22" y="24" width="86" height="38" rx="2" fill="#49535a" /><rect x="28" y="30" width="74" height="13" fill="#f3f5f6" />
    {[36, 54, 72, 90].map((x) => <rect key={x} x={x} y="43" width="8" height="9" fill="#d2ab3a" />)}
  </Svg>
);
const Segments = () => (
  <Svg w={100} h={120}>
    <rect x="10" y="8" width="80" height="104" rx="4" fill={BODY} />
    <g stroke="#ff3b30" strokeWidth="9" strokeLinecap="round"><path d="M36 26h30M72 32l-3 22M67 66l-3 22M28 94h30M27 66l-3 22M32 32l-3 22M33 60h28" /></g>
  </Svg>
);
const Matrix = () => (
  <Svg w={110} h={110}>
    <rect x="6" y="6" width="98" height="98" rx="4" fill={BODY} />
    {Array.from({ length: 36 }, (_, i) => <circle key={i} cx={17 + (i % 6) * 15.2} cy={17 + Math.floor(i / 6) * 15.2} r="5" fill={[7, 10, 13, 16, 25, 28, 32, 33].includes(i) ? '#ff3b30' : EDGE} />)}
  </Svg>
);
const Board = () => (
  <Svg w={150} h={110}>
    <rect x="10" y="10" width="130" height="90" rx="6" fill="#1f7a55" />
    <path d="M40 34H62M40 56H58M92 44h22v26M92 66h10v18" stroke="#6cc39c" strokeWidth="3" fill="none" />
    <rect x="56" y="30" width="38" height="38" rx="3" fill="#25292d" /><circle cx="122" cy="28" r="6" fill="#d2ab3a" />
    {[26, 42, 58, 74, 90, 106, 122].map((x) => <circle key={x} cx={x} cy="90" r="4.500" fill="#d2ab3a" />)}
  </Svg>
);
const Stepper = () => (
  <Svg w={120} h={120}>
    <rect x="12" y="12" width="96" height="96" rx="12" fill={BODY} /><rect x="12" y="12" width="96" height="96" rx="12" fill="none" stroke="#a3acb4" strokeWidth="4" />
    <circle cx="60" cy="60" r="28" fill="#a3acb4" /><circle cx="60" cy="60" r="11" fill="#e9edf0" />
    {[26, 94].flatMap((x) => [26, 94].map((y) => <circle key={`${x}${y}`} cx={x} cy={y} r="5" fill="#d5dbdf" />))}
  </Svg>
);
const Fan = () => (
  <Svg w={120} h={120}>
    <rect x="8" y="8" width="104" height="104" rx="10" fill={BODY} /><circle cx="60" cy="60" r="46" fill="var(--pic)" />
    {[0, 72, 144, 216, 288].map((a) => <path key={a} d="M60 60C50 40 58 20 78 22 82 38 74 52 60 60z" fill={EDGE} transform={`rotate(${a} 60 60)`} />)}
    <circle cx="60" cy="60" r="14" fill="#a3acb4" />
  </Svg>
);
const Pump = () => (
  <Svg w={150} h={100}>
    <rect x="54" y="26" width="84" height="48" rx="6" fill="#a3acb4" /><circle cx="42" cy="52" r="32" fill="#2668c4" /><circle cx="42" cy="52" r="13" fill="#8fb6ea" /><rect x="28" y="4" width="16" height="24" rx="3" fill="#1d4f97" />
  </Svg>
);
const Battery = () => (
  <Svg w={170} h={70}>
    <rect x="8" y="12" width="140" height="46" rx="6" fill={BODY} /><path d="M104 12h38a6 6 0 0 1 6 6v34a6 6 0 0 1-6 6h-38z" fill="#c8752e" />
    <rect x="148" y="25" width="12" height="20" rx="3" fill="#b9c1c8" /><rect x="10" y="16" width="136" height="6" rx="3" fill="#fff" opacity=".25" /><path d="M118 35h14M125 28v14" stroke="#fff" strokeWidth="4" />
  </Svg>
);
const Adapter = () => (
  <Svg w={150} h={110}>
    <path d="M108 66c26 0 14 34 34 34" stroke={EDGE} strokeWidth="6" fill="none" /><rect x="24" y="20" width="86" height="68" rx="9" fill={BODY} />
    <path d="M6 42h20M6 66h20" stroke="#a3acb4" strokeWidth="8" /><path d="M70 32L54 58h14l-6 20 20-28H68z" fill="#f2c200" />
  </Svg>
);
const GlassFuse = () => (
  <Svg w={170} h={60}>
    <rect x="30" y="12" width="110" height="36" fill="#bcd3dc" /><path d="M36 30q12-9 24 0t24 0 24 0 26 0" stroke="#6c7780" strokeWidth="2.500" fill="none" />
    <rect x="36" y="16" width="98" height="5" rx="2" fill="#fff" opacity=".7" /><rect x="8" y="9" width="30" height="42" rx="4" fill="#aab3ba" /><rect x="132" y="9" width="30" height="42" rx="4" fill="#aab3ba" />
  </Svg>
);
const BladeFuse = ({ color }: { color: string }) => (
  <Svg w={110} h={110}>
    <path d="M24 56h18v44H24zM68 56h18v44H68z" fill="#b9c1c8" /><path d="M10 12h90v36H88v14H22V48H10z" fill={color} /><path d="M36 42q19-26 38 0" stroke="#fff" strokeWidth="4" fill="none" />
  </Svg>
);
const Bag = () => (
  <Svg w={120} h={120}>
    <path d="M18 24h84v80a6 6 0 0 1-6 6H24a6 6 0 0 1-6-6z" fill="#a8bcc4" /><rect x="18" y="12" width="84" height="16" rx="3" fill="#7f97a1" />
    <rect x="34" y="48" width="52" height="34" rx="3" fill="#fff7d9" /><path d="M42 59h36M42 70h24" stroke="#8a8467" strokeWidth="3" />
  </Svg>
);

function draw(f: Form): ReactNode {
  switch (f.kind) {
    case 'axial': return <Axial bands={f.bands} />;
    case 'cement': return <Cement mark={f.mark} />;
    case 'chip': return f.body === 'led' ? <LedChip color={f.color} /> : <Chip body={f.color} mark={f.mark} />;
    case 'can': return <Can mark={f.mark.split(' ')[0]!} />;
    case 'disc': case 'drop': return <Drop color={f.color} mark={f.mark} dark={f.dark} />;
    case 'film': return <Film mark={f.mark} />;
    case 'coil': return f.smd ? <Chip body="#3b4248" mark={f.mark} /> : <Coil />;
    case 'diode': return <Diode mark={f.mark} glass={f.glass} />;
    case 'diodeSmd': return <Chip body="#25292d" mark={f.mark} />;
    case 'bridge': return <Ic mark={f.mark} pins={4} quad={false} />;
    case 'led': return <Led color={f.color} rgb={f.rgb} />;
    case 'to92': return <To92 mark={f.mark} />;
    case 'power': return <To220 mark={f.mark} />;
    case 'sot': return <Sot mark={f.mark} tab={f.body !== 'sot23'} />;
    case 'ic': return <Ic mark={f.mark} pins={f.pins} quad={f.style === 'quad' || f.style === 'flat'} />;
    case 'knob': return <Knob shaft="#49535a" />;
    case 'encoder': return <Knob shaft="#2f64b8" />;
    case 'trimmer': case 'multiturn': return <Trimmer mark={f.mark} />;
    case 'fader': return <Fader />;
    case 'tact': return <Tact color="#59636b" />;
    case 'push': return <Tact color="#d23a33" />;
    case 'toggle': return <Toggle />;
    case 'rocker': return <Rocker />;
    case 'dipSwitch': return <DipSwitch />;
    case 'limit': return <LimitSwitch />;
    case 'relay': return <Relay mark={f.mark} />;
    case 'crystal': return <Crystal tube={f.tube} mark={f.mark} />;
    case 'terminal': return <Terminal />;
    case 'header': return <Header female={f.female} />;
    case 'usb': return <Usb />;
    case 'jack': case 'jackP2': return <Jack />;
    case 'glassFuse': return <GlassFuse />;
    case 'bladeFuse': return <BladeFuse color={f.color} />;
    case 'segments': return <Segments />;
    case 'matrix': return <Matrix />;
    case 'board': return <Board />;
    case 'stepper': return <Stepper />;
    case 'fan': return <Fan />;
    case 'pump': return <Pump />;
    case 'solenoid': return <Coil solenoid />;
    case 'battery': return <Battery />;
    case 'adapter': return <Adapter />;
    case 'bag': return <Bag />;
  }
}

/** Ilustração da peça. É decorativa: os mesmos dados aparecem sempre em texto ao lado. */
export function Part({ item }: { item: Component }) {
  const name = drawingFor(item);
  return <span className="pic">{name ? <img src={drawing(name)} alt="" loading="lazy" decoding="async" draggable={false} /> : draw(formOf(item))}</span>;
}

const SAMPLES: Record<ComponentType, Partial<Component>> = {
  resistor: { specs: { resistencia: { base: 4700, raw: '4k7' } } },
  potenciometro: { specs: { subtipo: 'rotativo' } },
  capacitor: { specs: { capacitancia: { base: 1e-3, raw: '1000uF' }, dieletrico: 'eletrolítico' } },
  indutor: {}, diodo: {}, led: { specs: { cor: 'vermelho' } }, transistor: { reference: 'BC547', package: 'TO-92' },
  ci: { reference: 'NE555P', package: 'DIP-8' }, regulador: { reference: 'L7805', package: 'TO-220' },
  chave: { specs: { subtipo: 'deslizante' } }, rele: { reference: '5 V' }, cristal: { specs: { frequencia: { base: 16e6, raw: '16MHz' } } },
  conector: { specs: { subtipo: 'borne' } }, sensor: { reference: 'HC-SR04' }, display: { specs: { subtipo: 'LCD' } },
  modulo: { reference: 'Arduino Uno' }, motor: { specs: { subtipo: 'DC' } }, fonte: { specs: { subtipo: 'bateria' } }, fusivel: {}, outro: {},
};

/** Ilustração que representa um tipo inteiro. */
export const TypePicture = ({ type }: { type: ComponentType }) =>
  <Part item={{ id: type, type, reference: '', specs: {}, package: '', ...SAMPLES[type] } as Component} />;
