import React, { useState } from 'react';
import { getLocalLogoFallbackUrl, getLogoUrl } from '../lib/dataClient';
import { ALL_PARTY_DEFAULTS, partyDisplayLabel } from '../lib/format';
import type { PartyMeta } from '../types/election';

interface PartyBadgeProps {
  partyCode: string;
  partiesMap: Record<string, PartyMeta>;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  showFullName?: boolean;
  showLogo?: boolean;
  hideCode?: boolean;
}

export const PartyBadge: React.FC<PartyBadgeProps> = ({
  partyCode,
  partiesMap,
  size = 'sm',
  showFullName = false,
  showLogo = true,
  hideCode = false,
}) => {
  const [useFallback, setUseFallback] = useState(false);
  const meta =
    partiesMap[partyCode] ||
    ALL_PARTY_DEFAULTS[partyCode] ||
    partiesMap['BAGIMSIZ'] ||
    ALL_PARTY_DEFAULTS['BAGIMSIZ'];
  const color = meta?.color ?? '#64748b';
  const logoSrc = meta
    ? useFallback
      ? getLocalLogoFallbackUrl(meta.logo)
      : getLogoUrl(meta.logo)
    : '';

  const label = partyDisplayLabel(partyCode);

  return (
    <span className="party-badge" title={meta?.fullName ?? label}>
      {showLogo && meta && (
        <span className={`party-logo-frame party-logo-${size}`}>
          <img
            src={logoSrc}
            alt={`${label} logosu`}
            loading="lazy"
            onError={() => {
              if (!useFallback) setUseFallback(true);
            }}
          />
        </span>
      )}
      {!hideCode && (
        <span className="party-code-chip">
          <span className="party-swatch" style={{ backgroundColor: color }} />
          <span>{showFullName && meta ? `${label} · ${meta.fullName}` : label}</span>
        </span>
      )}
    </span>
  );
};
