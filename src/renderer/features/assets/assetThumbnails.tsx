import { memo } from 'react';
import type { Character, NamedCustomBackground, NamedCustomObject } from '../../../shared/schemas';

/**
 * Crisp visual mini-thumbnails for Props (replacing generic identical blue dots).
 */
export const PropMiniThumbnail = memo(function PropMiniThumbnail({
  id,
  label,
  custom,
}: {
  id: string;
  label?: string;
  custom?: NamedCustomObject;
}) {
  if (custom?.imagePath) {
    return (
      <span className="w-10 h-10 rounded-[var(--radius-sm)] border border-border bg-canvas overflow-hidden shrink-0 inline-flex items-center justify-center">
        <img
          src={custom.imagePath}
          alt={label ?? custom.label ?? id}
          className="w-full h-full object-contain p-0.5"
        />
      </span>
    );
  }

  const primary = custom?.primaryColor ?? '#3B82F6';
  const secondary = custom?.secondaryColor ?? '#93C5FD';
  const accent = custom?.accentColor ?? '#F59E0B';
  const key = (custom?.basePropId ?? id).toLowerCase();

  const renderShape = () => {
    if (custom?.parts && custom.parts.length > 0) {
      return (
        <svg viewBox="0 0 40 40" className="w-full h-full" aria-hidden="true">
          <rect width="40" height="40" rx="6" fill="#0F172A" />
          {custom.parts.slice(0, 8).map((part, idx) => {
            const cx = 20 + (part.x / 120) * 14;
            const cy = 20 + (part.y / 120) * 14;
            const w = Math.max(4, Math.min(24, ((part.width ?? (part.radius ?? 28) * 2) / 140) * 20));
            const h = Math.max(4, Math.min(24, ((part.height ?? (part.radius ?? 28) * 2) / 140) * 20));
            const fill = part.fill ?? primary;
            if (part.shape === 'circle' || part.shape === 'ellipse') {
              return <ellipse key={idx} cx={cx} cy={cy} rx={w / 2} ry={h / 2} fill={fill} />;
            }
            if (part.shape === 'triangle') {
              return (
                <polygon
                  key={idx}
                  points={`${cx},${cy - h / 2} ${cx + w / 2},${cy + h / 2} ${cx - w / 2},${cy + h / 2}`}
                  fill={fill}
                />
              );
            }
            return (
              <rect
                key={idx}
                x={cx - w / 2}
                y={cy - h / 2}
                width={w}
                height={h}
                rx={part.shape === 'rounded-rect' ? 3 : 1}
                fill={fill}
              />
            );
          })}
        </svg>
      );
    }

    if (custom) {
      switch (custom.kind) {
        case 'planet':
          return (
            <svg viewBox="0 0 40 40" className="w-full h-full" aria-hidden="true">
              <rect width="40" height="40" rx="6" fill="#0B1120" />
              <circle cx="20" cy="20" r="10" fill={primary} />
              <ellipse cx="20" cy="20" rx="16" ry="4.5" fill="none" stroke={accent} strokeWidth="2" transform="rotate(-18 20 20)" />
            </svg>
          );
        case 'vehicle':
          return (
            <svg viewBox="0 0 40 40" className="w-full h-full" aria-hidden="true">
              <rect width="40" height="40" rx="6" fill="#0F172A" />
              <rect x="7" y="15" width="26" height="11" rx="3" fill={primary} />
              <rect x="11" y="17.5" width="9" height="4.5" rx="1" fill={secondary} />
              <circle cx="13" cy="28" r="3" fill="#F8FAFC" />
              <circle cx="27" cy="28" r="3" fill="#F8FAFC" />
            </svg>
          );
        case 'animal':
          return (
            <svg viewBox="0 0 40 40" className="w-full h-full" aria-hidden="true">
              <rect width="40" height="40" rx="6" fill="#0F172A" />
              <circle cx="13" cy="13" r="4.5" fill={primary} />
              <circle cx="27" cy="13" r="4.5" fill={primary} />
              <circle cx="20" cy="22" r="10" fill={primary} />
              <circle cx="16.5" cy="20" r="1.5" fill="#0F172A" />
              <circle cx="23.5" cy="20" r="1.5" fill="#0F172A" />
              <ellipse cx="20" cy="25" rx="3.5" ry="2.2" fill={accent} />
            </svg>
          );
        case 'badge':
          return (
            <svg viewBox="0 0 40 40" className="w-full h-full" aria-hidden="true">
              <rect width="40" height="40" rx="6" fill="#0F172A" />
              <rect x="7" y="10" width="26" height="20" rx="4" fill={primary} stroke={secondary} strokeWidth="1.5" />
              <rect x="11" y="15" width="12" height="3" rx="1.5" fill="#FFFFFF" opacity="0.9" />
              <rect x="11" y="21" width="18" height="3" rx="1.5" fill={accent} />
            </svg>
          );
        default:
          return (
            <svg viewBox="0 0 40 40" className="w-full h-full" aria-hidden="true">
              <rect width="40" height="40" rx="6" fill="#0F172A" />
              <rect x="9" y="10" width="22" height="20" rx="4" fill={primary} stroke={secondary} strokeWidth="1.8" />
              <circle cx="20" cy="20" r="4" fill={accent} />
            </svg>
          );
      }
    }

    // Built-in prop recognizable category art
    if (/money|coin|piggy|bank|wallet|gold|card|bill|receipt|cash|dong|dollar|salary/.test(key)) {
      return (
        <svg viewBox="0 0 40 40" className="w-full h-full" aria-hidden="true">
          <rect width="40" height="40" rx="6" fill="#0F1D17" />
          <rect x="6" y="12" width="28" height="16" rx="3" fill="#16A34A" stroke="#86EFAC" strokeWidth="1.5" />
          <circle cx="20" cy="20" r="4.5" fill="#FACC15" />
        </svg>
      );
    }
    if (/phone|laptop|tablet|screen|monitor|camera|mic|tv|computer|ai|chip|wifi/.test(key)) {
      return (
        <svg viewBox="0 0 40 40" className="w-full h-full" aria-hidden="true">
          <rect width="40" height="40" rx="6" fill="#0F172A" />
          <rect x="8" y="9" width="24" height="17" rx="2.5" fill="#1E3A8A" stroke="#60A5FA" strokeWidth="1.5" />
          <rect x="15" y="28" width="10" height="3" rx="1.5" fill="#94A3B8" />
          <circle cx="20" cy="17.5" r="3.5" fill="#38BDF8" />
        </svg>
      );
    }
    if (/coffee|tea|cup|bowl|noodle|pho|bread|cake|food|drink|milk|bottle|plate/.test(key)) {
      return (
        <svg viewBox="0 0 40 40" className="w-full h-full" aria-hidden="true">
          <rect width="40" height="40" rx="6" fill="#1C140D" />
          <path d="M10 17 H26 V26 C26 29 23 31 18 31 C13 31 10 29 10 26 Z" fill="#F59E0B" stroke="#FDE68A" strokeWidth="1.5" />
          <path d="M26 19 H29 C31 19 31 24 29 24 H26" fill="none" stroke="#FDE68A" strokeWidth="1.8" />
          <path d="M15 11 Q16 14 15 15 M21 10 Q22 13 21 15" stroke="#FED7AA" strokeWidth="1.4" strokeLinecap="round" fill="none" />
        </svg>
      );
    }
    if (/house|home|building|office|key|door|window|shop|apartment|city/.test(key)) {
      return (
        <svg viewBox="0 0 40 40" className="w-full h-full" aria-hidden="true">
          <rect width="40" height="40" rx="6" fill="#171C2B" />
          <polygon points="20,8 32,19 8,19" fill="#EF4444" />
          <rect x="11" y="19" width="18" height="13" rx="1.5" fill="#E2E8F0" />
          <rect x="17" y="23" width="6" height="9" fill="#475569" />
        </svg>
      );
    }
    if (/tree|plant|leaf|flower|rock|stone|cloud|sun|moon|star|fire|water|wave/.test(key)) {
      return (
        <svg viewBox="0 0 40 40" className="w-full h-full" aria-hidden="true">
          <rect width="40" height="40" rx="6" fill="#0D1F18" />
          <rect x="18" y="23" width="4" height="10" rx="1" fill="#A16207" />
          <circle cx="20" cy="17" r="9" fill="#22C55E" />
          <circle cx="15" cy="18" r="5" fill="#4ADE80" opacity="0.65" />
        </svg>
      );
    }
    if (/car|bus|bike|motor|scooter|plane|train|boat|ship|traffic/.test(key)) {
      return (
        <svg viewBox="0 0 40 40" className="w-full h-full" aria-hidden="true">
          <rect width="40" height="40" rx="6" fill="#111827" />
          <rect x="7" y="15" width="26" height="12" rx="3" fill="#3B82F6" />
          <rect x="11" y="17.5" width="10" height="5" rx="1" fill="#BAE6FD" />
          <circle cx="13" cy="28" r="3" fill="#F8FAFC" stroke="#0F172A" strokeWidth="1.5" />
          <circle cx="27" cy="28" r="3" fill="#F8FAFC" stroke="#0F172A" strokeWidth="1.5" />
        </svg>
      );
    }
    if (/chart|graph|book|doc|paper|note|board|calendar|clock|alarm|lamp|bulb|idea|warning|alert|arrow|check|heart|trophy|medal/.test(key)) {
      return (
        <svg viewBox="0 0 40 40" className="w-full h-full" aria-hidden="true">
          <rect width="40" height="40" rx="6" fill="#17162A" />
          <rect x="9" y="8" width="22" height="24" rx="3" fill="#6366F1" stroke="#C7D2FE" strokeWidth="1.4" />
          <rect x="13" y="14" width="14" height="2.5" rx="1" fill="#FFFFFF" />
          <rect x="13" y="19" width="10" height="2.5" rx="1" fill="#A5B4FC" />
          <rect x="13" y="24" width="12" height="2.5" rx="1" fill="#FDE047" />
        </svg>
      );
    }

    let hash = 0;
    for (let i = 0; i < key.length; i += 1) {
      hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
    }
    const hues = [205, 160, 35, 340, 265, 185, 18];
    const hue = hues[hash % hues.length]!;
    return (
      <svg viewBox="0 0 40 40" className="w-full h-full" aria-hidden="true">
        <rect width="40" height="40" rx="6" fill={`hsl(${hue} 35% 14%)`} />
        <rect
          x="10"
          y="10"
          width="20"
          height="20"
          rx="5"
          fill={`hsl(${hue} 78% 55%)`}
          stroke={`hsl(${hue} 85% 82%)`}
          strokeWidth="1.5"
        />
        <circle cx="20" cy="20" r="4" fill="#FFFFFF" opacity="0.85" />
      </svg>
    );
  };

  return (
    <span className="w-10 h-10 rounded-[var(--radius-sm)] border border-border overflow-hidden shrink-0 inline-flex items-center justify-center shadow-[var(--shadow-sm)]">
      {renderShape()}
    </span>
  );
});

/**
 * Crisp visual mini-thumbnail for Backgrounds (built-in palette or custom uploaded image).
 */
export const BackgroundMiniThumbnail = memo(function BackgroundMiniThumbnail({
  skyTop,
  skyBottom,
  floor,
  accent,
  imagePath,
  label,
}: {
  skyTop: string;
  skyBottom?: string;
  floor: string;
  accent?: string;
  imagePath?: string;
  label?: string;
  custom?: NamedCustomBackground;
}) {
  if (imagePath) {
    return (
      <span className="w-11 h-10 rounded-[var(--radius-sm)] border border-border overflow-hidden shrink-0 inline-block bg-canvas">
        <img src={imagePath} alt={label ?? 'Bối cảnh'} className="w-full h-full object-cover" />
      </span>
    );
  }

  const gradId = `bg-${skyTop.replace('#', '')}-${floor.replace('#', '')}`;
  return (
    <span
      className="w-11 h-10 rounded-[var(--radius-sm)] border border-border overflow-hidden shrink-0 inline-block shadow-[var(--shadow-sm)]"
      aria-hidden="true"
    >
      <svg viewBox="0 0 44 40" className="w-full h-full">
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={skyTop} />
            <stop offset="100%" stopColor={skyBottom ?? skyTop} />
          </linearGradient>
        </defs>
        <rect width="44" height="27" fill={`url(#${gradId})`} />
        <circle cx="33" cy="10" r="4" fill={accent ?? '#FDE68A'} opacity="0.85" />
        <path d="M0 26 Q14 19 26 24 T44 22 L44 29 L0 29 Z" fill={accent ?? '#334155'} opacity="0.45" />
        <rect y="26" width="44" height="14" fill={floor} />
      </svg>
    </span>
  );
});

/**
 * Crisp mini-avatar portrait for Characters matching their actual palette & rig style.
 */
export const CharacterMiniThumbnail = memo(function CharacterMiniThumbnail({
  character,
}: {
  character: Character;
}) {
  const skin = character.palette.skin || '#F6C69C';
  const hair = character.palette.hair || '#1E293B';
  const shirt = character.palette.shirt || '#3B82F6';
  const isSticker = Boolean(character.stickerOutline) || character.rigStyle === 'stick-sticker';

  return (
    <span
      className="w-10 h-10 rounded-[var(--radius-sm)] border border-border bg-canvas overflow-hidden shrink-0 inline-flex items-center justify-center shadow-[var(--shadow-sm)]"
      aria-hidden="true"
    >
      <svg viewBox="0 0 40 40" className="w-full h-full">
        <rect width="40" height="40" fill="#111827" />
        {isSticker && (
          <>
            <circle cx="20" cy="17" r="11" fill="#FFFFFF" />
            <rect x="8" y="27" width="24" height="14" rx="8" fill="#FFFFFF" />
          </>
        )}
        <rect x="10" y="28" width="20" height="13" rx="7" fill={shirt} stroke="#0F172A" strokeWidth="1.2" />
        <circle cx="20" cy="17" r="9" fill={skin} stroke="#0F172A" strokeWidth="1.2" />
        <path
          d={
            character.gender === 'female'
              ? 'M10 18 C10 8 30 8 30 18 L31 25 C28 24 27 16 20 14 C13 16 12 24 9 25 Z'
              : 'M11 16 C11 8 29 8 29 16 C26 12 14 12 11 16 Z'
          }
          fill={hair}
        />
        <circle cx="17" cy="18" r="1.2" fill="#0F172A" />
        <circle cx="23" cy="18" r="1.2" fill="#0F172A" />
        <path d="M17.5 21.5 Q20 23.5 22.5 21.5" stroke="#0F172A" strokeWidth="1.2" fill="none" strokeLinecap="round" />
      </svg>
    </span>
  );
});
