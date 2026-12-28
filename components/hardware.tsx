import { useId } from 'react';
import { Gavel, Wrench } from 'lucide-react';

export type Device =
  'gpu' | 'tower' | 'monitor' | 'tools' | 'auction' | 'sales';
function Fan({ x, y, r }: { x: number; y: number; r: number }) {
  return (
    <g transform={'translate(' + x + ' ' + y + ') scale(' + r / 30 + ')'}>
      <circle r="31" fill="#10141e" stroke="#8793a6" strokeWidth="2" />
      <circle r="27" fill="none" stroke="currentColor" strokeWidth="2.5" />
      {Array.from({ length: 9 }, (_, i) => (
        <path
          key={i}
          d="M-4-5 Q-13-12-6-24 Q2-25 8-23 Q-4-15 3-5Z"
          fill="#647488"
          stroke="#a9b7c9"
          strokeWidth=".6"
          transform={'rotate(' + 40 * i + ')'}
        />
      ))}
      <circle r="8" fill="#232d39" stroke="currentColor" />
      <circle r="3" fill="#dce3f1" />
    </g>
  );
}

export function Hardware({ kind }: { kind: Device }) {
  const id = useId();
  const metal = 'url(#' + id + ')';
  return (
    <svg className="hardware" viewBox="0 0 220 154" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2=".8" y2="1">
          <stop stopColor="#fff" />
          <stop offset=".38" stopColor="#a3aec0" />
          <stop offset=".6" stopColor="#56657c" />
          <stop offset="1" stopColor="#293242" />
        </linearGradient>
      </defs>
      <ellipse cx="110" cy="137" rx="77" ry="7" fill="#070c18" opacity=".2" />
      {kind === 'gpu' && (
        <g transform="translate(14 57) skewY(-11)">
          <path d="M20 71v9h108v-9" fill="#e9bb64" />
          <path
            d="M6 0l15-10h163l10 10v56l-13 13H6Z"
            fill="#303a4c"
            stroke="#9daab8"
          />
          <path d="M10 0l12-9h158l-10 9Z" fill={metal} />
          <rect
            x="4"
            width="177"
            height="71"
            rx="10"
            fill={metal}
            stroke="#bfcadd"
          />
          <path
            d="M4 0h-9v85h6V7h6M14 5h150l10 10v41l-9 10H15l-6-7V12Z"
            fill="#222d3c"
          />
          <Fan x={39} y={35} r={28} />
          <Fan x={92} y={35} r={26} />
          <Fan x={145} y={35} r={28} />
          <path d="M69-4h61" stroke="currentColor" strokeWidth="3" />
        </g>
      )}
      {kind === 'tower' && (
        <g stroke="#91a1b9" strokeLinejoin="round">
          <path d="M48 25l58-16 74 15-58 18Z" fill={metal} />
          <path d="M48 25l74 17v99l-74-18Z" fill="#1b2331" />
          <g transform="translate(55 34) skewY(13)">
            <rect width="60" height="85" fill="#354456" />
            <Fan x={19} y={19} r={14} />
            <path
              d="M39 6v34m7-34v34M4 51h51"
              stroke="currentColor"
              strokeWidth="5"
            />
            <path d="M0 65h60v20H0" fill="#111924" />
            <path d="M0 0h60L0 80Z" fill="#ffffff12" stroke="none" />
          </g>
          <path d="M122 42l58-18v100l-58 17Z" fill="#202838" />
          <g transform="translate(150 36) skewY(-16)">
            <Fan x={0} y={21} r={20} />
            <Fan x={0} y={66} r={20} />
          </g>
        </g>
      )}
      {(kind === 'monitor' || kind === 'auction' || kind === 'sales') && (
        <g transform="translate(23 17) skewY(-3)">
          <path d="M73 86h26l4 28 27 7v5H41v-5l28-7Z" fill={metal} />
          <rect width="175" height="103" rx="9" fill={metal} stroke="#c9d4e4" />
          <rect x="5" y="5" width="165" height="91" rx="5" fill="#141b29" />
          <path d="M6 6h120L6 91Z" fill="#ffffff08" />
          {kind === 'auction' ? (
            <Gavel x={55} y={16} width={67} height={67} strokeWidth={1.7} />
          ) : kind === 'sales' ? (
            <g fill="currentColor">
              {[25, 42, 34, 65].map((h, i) => (
                <rect
                  key={i}
                  x={29 + 31 * i}
                  y={83 - h}
                  width="21"
                  height={h}
                  rx={4}
                  opacity={0.5 + i * 0.16}
                />
              ))}
            </g>
          ) : (
            <g stroke="currentColor" fill="none">
              <circle cx="83" cy="47" r="30" strokeWidth="6" />
              <path d="M105 68l19 16" strokeWidth="9" strokeLinecap="round" />
              <path d="M64 47h11l5-12 7 24 5-12h11" strokeWidth="3" />
            </g>
          )}
        </g>
      )}
      {kind === 'tools' && (
        <>
          <path
            d="M42 126l54-54 13 13-54 54Z M99 82l64-64 6 6-64 64Z"
            fill="currentColor"
            stroke="#293447"
          />
          <Wrench
            x={48}
            y={10}
            width={124}
            height={124}
            fill={metal}
            stroke="#52647a"
            strokeWidth={1}
            transform="translate(220 0) scale(-1 1)"
          />
        </>
      )}
    </svg>
  );
}
