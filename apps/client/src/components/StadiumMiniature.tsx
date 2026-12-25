import type { Club, Stadium } from '@misterfc/world';
import { getStadiumArtSrc } from '../data/stadium-art.js';

interface StadiumMiniatureProps {
  stadium: Stadium;
  club: Pick<Club, 'primaryColor' | 'secondaryColor' | 'name'>;
  className?: string;
}

const PITCH_COLORS: Readonly<Record<Stadium['pitchCondition'], string>> = {
  excelente: '#15803d',
  muitoBom: '#166534',
  ruim: '#6b7b2f',
  pessimo: '#7c6f3a',
};

export function StadiumMiniature({ stadium, club, className = '' }: StadiumMiniatureProps) {
  const artSrc = getStadiumArtSrc(stadium);
  const displayName = stadium.namingRights?.sponsorName
    ? `${stadium.name} · ${stadium.namingRights.sponsorName}`
    : stadium.name;

  if (artSrc) {
    return (
      <div
        data-testid="stadium-miniature"
        className={`relative overflow-hidden rounded-xl border border-slate-700 bg-slate-950 ${className}`}
      >
        <img
          src={artSrc}
          alt={`Estádio ${displayName}`}
          className="h-44 w-full object-cover"
        />
        {stadium.activeWork && (
          <span className="absolute right-2 top-2 rounded-md border border-amber-500/60 bg-amber-950/90 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-300">
            Em Obras
          </span>
        )}
      </div>
    );
  }

  // Geometria SVG deterministica parametrizada por capacidade, qualidade, cobertura e cores do clube
  const tier =
    stadium.capacity >= 55_000 ? 3 : stadium.capacity >= 30_000 ? 2 : 1;
  const pitchColor = PITCH_COLORS[stadium.pitchCondition];
  const primary = club.primaryColor || '#10b981';
  const secondary = club.secondaryColor || '#f8fafc';
  const standHeight = tier === 3 ? 34 : tier === 2 ? 28 : 20;
  const roofOpacity = stadium.hasRoof ? 0.92 : 0;
  const floodlightGlow = stadium.structureQuality >= 65 ? 0.9 : 0.4;

  return (
    <div
      data-testid="stadium-miniature"
      className={`relative overflow-hidden rounded-xl border border-slate-700/80 bg-slate-950 ${className}`}
    >
      <svg
        viewBox="0 0 360 180"
        role="img"
        aria-label={`Miniatura do estádio ${displayName}`}
        className="h-44 w-full block"
      >
        <defs>
          <linearGradient id={`sky-${stadium.id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0f172a" />
            <stop offset="100%" stopColor="#1e293b" />
          </linearGradient>
        </defs>

        {/* Fundo */}
        <rect x="0" y="0" width="360" height="180" fill={`url(#sky-${stadium.id})`} />

        {/* Torres de iluminacao */}
        {[40, 320].map((lx) => (
          <g key={lx}>
            <line x1={lx} y1="22" x2={lx} y2="62" stroke="#64748b" strokeWidth="3" />
            <rect
              x={lx - 10}
              y="16"
              width="20"
              height="8"
              rx="2"
              fill="#f8fafc"
              opacity={floodlightGlow}
            />
          </g>
        ))}

        {/* Arquibancada externa / anel superior */}
        <ellipse
          cx="180"
          cy="104"
          rx={142 + tier * 6}
          ry={54 + Math.round(standHeight * 0.25)}
          fill={primary}
          stroke={secondary}
          strokeWidth="3"
        />

        {/* Anéis intermediarios */}
        {tier >= 2 && (
          <ellipse
            cx="180"
            cy="104"
            rx="128"
            ry="47"
            fill="#1e293b"
            stroke={secondary}
            strokeWidth="1.5"
            strokeDasharray="6 3"
          />
        )}
        {tier >= 3 && (
          <ellipse
            cx="180"
            cy="104"
            rx="116"
            ry="41"
            fill={primary}
            opacity="0.72"
            stroke="#e2e8f0"
            strokeWidth="1"
          />
        )}

        {/* Anel interno de assentos */}
        <ellipse cx="180" cy="104" rx="106" ry="36" fill="#0f172a" />

        {/* Gramado */}
        <rect
          x="96"
          y="78"
          width="168"
          height="52"
          rx="4"
          fill={pitchColor}
          stroke="#ffffff"
          strokeWidth="1.5"
        />
        {/* Faixas de corte do gramado */}
        {[120, 144, 168, 192, 216, 240].map((fx) => (
          <rect
            key={fx}
            x={fx}
            y="78"
            width="12"
            height="52"
            fill="#ffffff"
            opacity="0.06"
          />
        ))}
        {/* Linha central e areas */}
        <line x1="180" y1="78" x2="180" y2="130" stroke="#ffffff" strokeWidth="1.2" opacity="0.85" />
        <circle cx="180" cy="104" r="10" fill="none" stroke="#ffffff" strokeWidth="1.2" opacity="0.85" />
        <rect x="96" y="90" width="22" height="28" fill="none" stroke="#ffffff" strokeWidth="1.2" opacity="0.85" />
        <rect x="242" y="90" width="22" height="28" fill="none" stroke="#ffffff" strokeWidth="1.2" opacity="0.85" />

        {/* Cobertura (quando hasRoof = true) */}
        {stadium.hasRoof && (
          <path
            d="M 46 92 A 136 48 0 0 1 314 92 L 290 92 A 112 36 0 0 0 70 92 Z"
            fill="#e2e8f0"
            opacity={roofOpacity}
          />
        )}

        {/* Faixa de naming rights */}
        <rect x="90" y="152" width="180" height="18" rx="4" fill="#0f172a" stroke="#334155" />
        <text
          x="180"
          y="164"
          textAnchor="middle"
          fill="#f8fafc"
          fontSize="9"
          fontWeight="700"
          letterSpacing="0.5"
        >
          {displayName.length > 28 ? `${displayName.slice(0, 27)}…` : displayName}
        </text>
      </svg>

      <div className="absolute left-2.5 top-2.5 flex items-center gap-1.5">
        <span className="rounded-md border border-slate-700 bg-slate-950/90 px-2 py-0.5 text-[10px] font-bold text-slate-200 tabular-nums">
          {stadium.capacity.toLocaleString('pt-BR')} lug.
        </span>
        {stadium.hasRoof && (
          <span className="rounded-md border border-sky-500/40 bg-sky-950/90 px-2 py-0.5 text-[10px] font-semibold text-sky-300">
            Coberto
          </span>
        )}
      </div>

      {stadium.activeWork && (
        <span className="absolute right-2.5 top-2.5 rounded-md border border-amber-500/60 bg-amber-950/95 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-300">
          Em Obras · -{Math.round(stadium.activeWork.capacityReductionPct * 100)}%
        </span>
      )}
    </div>
  );
}
