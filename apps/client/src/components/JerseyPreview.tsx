import type { Club, SponsorshipSlot } from '@misterfc/world';

interface JerseyPreviewProps {
  club: Pick<Club, 'primaryColor' | 'secondaryColor' | 'shortName' | 'sponsorships'>;
  currentYear: number;
}

function getSlotLabel(
  sponsorships: Club['sponsorships'],
  slot: SponsorshipSlot,
  year: number,
): string {
  const active = sponsorships.find((c) => c.slot === slot && c.endYear >= year);
  if (!active) return 'Livre';
  return active.sponsorName.length > 14
    ? `${active.sponsorName.slice(0, 13)}…`
    : active.sponsorName;
}

function isLightColor(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return r * 0.299 + g * 0.587 + b * 0.114 > 170;
}

export function JerseyPreview({ club, currentYear }: JerseyPreviewProps) {
  const primary = club.primaryColor || '#0f172a';
  const secondary = club.secondaryColor || '#10b981';
  const textColor = isLightColor(primary) ? '#0f172a' : '#f8fafc';
  const badgeBg = isLightColor(primary) ? '#0f172a' : '#ffffff';
  const badgeText = isLightColor(primary) ? '#ffffff' : '#0f172a';

  const master = getSlotLabel(club.sponsorships, 'master', currentYear);
  const kit = getSlotLabel(club.sponsorships, 'fornecedorMaterial', currentYear);
  const costas = getSlotLabel(club.sponsorships, 'costas', currentYear);
  const manga = getSlotLabel(club.sponsorships, 'manga', currentYear);
  const ombro = getSlotLabel(club.sponsorships, 'ombro', currentYear);
  const calcao = getSlotLabel(club.sponsorships, 'calcao', currentYear);

  return (
    <div
      data-testid="jersey-preview"
      className="flex flex-col items-center justify-center rounded-xl border border-slate-800 bg-slate-950/75 p-3"
    >
      <svg
        viewBox="0 0 360 190"
        role="img"
        aria-label={`Prévia da camisa do ${club.shortName} com patrocinadores`}
        className="h-48 w-full max-w-[380px]"
      >
        {/* Frente da camisa */}
        <g transform="translate(8, 6)">
          <text x="80" y="10" textAnchor="middle" fill="#94a3b8" fontSize="9" fontWeight="700">
            FRENTE
          </text>
          <path
            d="M46 22 L62 16 Q80 28 98 16 L114 22 L144 46 L130 68 L112 56 L112 134 L48 134 L48 56 L30 68 L16 46 Z"
            fill={primary}
            stroke={secondary}
            strokeWidth="2.5"
          />
          {/* Fornecedor */}
          <text x="64" y="48" textAnchor="middle" fill={textColor} fontSize="7.5" fontWeight="700">
            {kit}
          </text>
          {/* Escudo */}
          <circle cx="96" cy="46" r="8" fill={badgeBg} stroke={secondary} strokeWidth="1.2" />
          <text x="96" y="49" textAnchor="middle" fill={badgeText} fontSize="5.5" fontWeight="900">
            {club.shortName.slice(0, 3)}
          </text>
          {/* Ombro */}
          <text x="58" y="29" textAnchor="middle" fill={textColor} fontSize="6" opacity="0.85">
            {ombro === 'Livre' ? 'Ombro?' : ombro}
          </text>
          {/* Manga */}
          <text x="128" y="54" textAnchor="middle" fill={textColor} fontSize="6" fontWeight="700">
            {manga === 'Livre' ? 'Manga?' : manga}
          </text>
          {/* Master */}
          <rect
            x="53"
            y="68"
            width="54"
            height="24"
            rx="3"
            fill={master === 'Livre' ? 'rgba(15,23,42,0.5)' : 'rgba(255,255,255,0.92)'}
            stroke={master === 'Livre' ? '#94a3b8' : secondary}
            strokeDasharray={master === 'Livre' ? '3 2' : undefined}
          />
          <text
            x="80"
            y="83"
            textAnchor="middle"
            fill={master === 'Livre' ? '#e2e8f0' : '#0f172a'}
            fontSize="7"
            fontWeight="800"
          >
            {master}
          </text>
          {/* Calcao */}
          <path
            d="M50 142 L110 142 L116 176 L86 176 L80 158 L74 176 L44 176 Z"
            fill={secondary}
            stroke={primary}
            strokeWidth="2"
          />
          <text
            x="98"
            y="167"
            textAnchor="middle"
            fill={isLightColor(secondary) ? '#0f172a' : '#f8fafc'}
            fontSize="6"
            fontWeight="700"
          >
            {calcao === 'Livre' ? 'Calção?' : calcao}
          </text>
        </g>

        {/* Costas da camisa */}
        <g transform="translate(190, 6)">
          <text x="80" y="10" textAnchor="middle" fill="#94a3b8" fontSize="9" fontWeight="700">
            COSTAS
          </text>
          <path
            d="M46 22 L62 16 Q80 22 98 16 L114 22 L144 46 L130 68 L112 56 L112 134 L48 134 L48 56 L30 68 L16 46 Z"
            fill={primary}
            stroke={secondary}
            strokeWidth="2.5"
          />
          {/* Numero ficticio */}
          <text x="80" y="88" textAnchor="middle" fill={textColor} fontSize="34" fontWeight="900" opacity="0.9">
            10
          </text>
          {/* Patrocinador costas */}
          <rect
            x="53"
            y="102"
            width="54"
            height="18"
            rx="3"
            fill={costas === 'Livre' ? 'rgba(15,23,42,0.5)' : 'rgba(255,255,255,0.92)'}
            stroke={costas === 'Livre' ? '#94a3b8' : secondary}
            strokeDasharray={costas === 'Livre' ? '3 2' : undefined}
          />
          <text
            x="80"
            y="114"
            textAnchor="middle"
            fill={costas === 'Livre' ? '#e2e8f0' : '#0f172a'}
            fontSize="6.5"
            fontWeight="800"
          >
            {costas}
          </text>
        </g>
      </svg>

      <div className="mt-1 flex flex-wrap justify-center gap-x-3 gap-y-1 text-[10px] text-slate-400">
        <span>Master: <strong className="text-slate-200">{master}</strong></span>
        <span>Material: <strong className="text-slate-200">{kit}</strong></span>
        <span>Costas: <strong className="text-slate-200">{costas}</strong></span>
        <span>Manga: <strong className="text-slate-200">{manga}</strong></span>
        <span>Ombro: <strong className="text-slate-200">{ombro}</strong></span>
        <span>Calção: <strong className="text-slate-200">{calcao}</strong></span>
      </div>
    </div>
  );
}
