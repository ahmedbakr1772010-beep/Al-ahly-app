import React, {useEffect, useState} from 'react';
import {TeamInfo} from '../types';

interface AhlyEmblemProps {
  className?: string;
  size?: number;
}

const STAR_POSITIONS = [
  {cx: 9, cy: 6.8, s: 0.72},
  {cx: 14.3, cy: 4.9, s: 0.8},
  {cx: 20, cy: 3.9, s: 0.96},
  {cx: 25.7, cy: 4.9, s: 0.8},
  {cx: 31, cy: 6.8, s: 0.72},
];

const AHLY_REAL_LOGO_URL = 'https://semedia.filgoal.com/Photos/Team/Medium/1.png';

const AhlyFallbackSvg: React.FC<AhlyEmblemProps> = ({className = '', size = 36}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 40 46"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-label="شعار النادي الأهلي"
  >
    {STAR_POSITIONS.map((st, idx) => (
      <path
        key={idx}
        transform={`translate(${st.cx} ${st.cy}) scale(${st.s})`}
        d="M0 -3.2L0.9 -0.95L3.3 -0.75L1.45 0.85L2.02 3.2L0 1.9L-2.02 3.2L-1.45 0.85L-3.3 -0.75L-0.9 -0.95Z"
        fill="#E2C275"
      />
    ))}
    <path
      d="M6 12.5C6 11.4 6.9 10.5 8 10.5H32C33.1 10.5 34 11.4 34 12.5V25.5C34 34 27.6 40.6 20 43.6C12.4 40.6 6 34 6 25.5V12.5Z"
      fill="#C1121F"
      stroke="#C49A3A"
      strokeWidth="1.6"
    />
    <path
      d="M11 10.5H16.5L10.3 32.8C8.4 30.7 7.1 28 7.1 25.2V12.5C7.1 11.4 8.9 10.5 11 10.5Z"
      fill="#FFFFFF"
      fillOpacity="0.16"
    />
    <path
      d="M20 16.5L27.8 20L25.5 22L21.9 20.9L23.5 30.5L20 28.2L16.5 30.5L18.1 20.9L14.5 22L12.2 20L20 16.5Z"
      fill="#FFFFFF"
    />
    <rect x="14.2" y="33.2" width="11.6" height="2" rx="1" fill="#E2C275" />
  </svg>
);

export const AhlyEmblem: React.FC<AhlyEmblemProps> = ({className = '', size = 36}) => {
  const [imgFailed, setImgFailed] = useState(false);

  if (imgFailed) {
    return <AhlyFallbackSvg className={className} size={size} />;
  }

  return (
    <img
      src={AHLY_REAL_LOGO_URL}
      alt="شعار النادي الأهلي"
      width={size}
      height={size}
      referrerPolicy="no-referrer"
      onError={() => setImgFailed(true)}
      className={`object-contain shrink-0 ${className}`}
      style={{width: size, height: size}}
    />
  );
};

interface ClubBadgeProps {
  team: TeamInfo;
  size?: 'sm' | 'md' | 'lg';
}

export const ClubBadge: React.FC<ClubBadgeProps> = ({team, size = 'md'}) => {
  const px = size === 'sm' ? 28 : size === 'lg' ? 54 : 38;
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [team.logoUrl]);

  const logoSrc =
    team.logoUrl && /^https?:\/\//i.test(team.logoUrl)
      ? team.logoUrl
      : team.isAhly
        ? 'https://semedia.filgoal.com/Photos/Team/Medium/1.png'
        : undefined;

  if (logoSrc && !imgFailed) {
    return (
      <div
        className="flex items-center justify-center shrink-0 rounded-full bg-white/95 p-0.5 shadow-2xs ring-1 ring-black/5 dark:ring-white/10 overflow-hidden"
        style={{width: px, height: px}}
      >
        <img
          src={logoSrc}
          alt={team.name}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-contain"
        />
      </div>
    );
  }

  if (team.isAhly) {
    return (
      <div
        className="flex items-center justify-center shrink-0"
        style={{width: px, height: px}}
      >
        <AhlyEmblem size={px} />
      </div>
    );
  }

  return (
    <svg
      width={px}
      height={px}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="shrink-0"
      aria-label={`شعار ${team.name}`}
    >
      <path
        d="M6 8C6 6.89543 6.89543 6 8 6H32C33.1046 6 34 6.89543 34 8V21.5C34 29.2 27.8 35 20 37.5C12.2 35 6 29.2 6 21.5V8Z"
        fill={team.primaryColor}
        stroke="rgba(255,255,255,0.22)"
        strokeWidth="1.2"
      />
      <path
        d="M6 12H34V16H6V12Z"
        fill={team.secondaryColor}
        fillOpacity="0.28"
      />
      <text
        x="20"
        y="25"
        textAnchor="middle"
        fill="#FFFFFF"
        fontSize="11"
        fontWeight="700"
        fontFamily="Cairo, IBM Plex Sans Arabic, sans-serif"
      >
        {team.shortName}
      </text>
    </svg>
  );
};
