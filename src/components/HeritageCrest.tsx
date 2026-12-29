import React from 'react';
import { OFFICIAL_CALLIGRAPHY_SRC, OFFICIAL_CALLIGRAPHY_ALT } from '../constants/brand';

interface HeritageCrestProps {
  className?: string;
  size?: number;
}

export const HeritageCrest: React.FC<HeritageCrestProps> = ({ className = '', size = 48 }) => {
  return (
    <span
      style={{ width: size, height: size }}
      className={`inline-flex items-center justify-center rounded-xl bg-white dark:bg-slate-800 border border-[#E6DFD1] dark:border-slate-700 p-1 shadow-xs overflow-hidden shrink-0 ${className}`}
    >
      <img
        src={OFFICIAL_CALLIGRAPHY_SRC}
        alt={OFFICIAL_CALLIGRAPHY_ALT}
        width={size}
        height={size}
        referrerPolicy="no-referrer"
        decoding="async"
        className="w-full h-full object-contain mix-blend-multiply dark:invert dark:mix-blend-screen"
      />
    </span>
  );
};

export const FemaleHeritageBadge: React.FC<{ size?: number; className?: string }> = ({
  size = 32,
  className = ''
}) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="رمز العائلة النسائي"
    >
      <defs>
        <linearGradient id="femaleRose" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#f472b6" />
          <stop offset="50%" stopColor="#db2777" />
          <stop offset="100%" stopColor="#9d174d" />
        </linearGradient>
        <linearGradient id="femaleGold" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#fde047" />
          <stop offset="100%" stopColor="#ca8a04" />
        </linearGradient>
      </defs>

      <circle cx="50" cy="50" r="46" fill="rgba(255, 241, 242, 0.95)" stroke="url(#femaleRose)" strokeWidth="2" />
      <circle cx="50" cy="50" r="38" stroke="url(#femaleGold)" strokeWidth="1" strokeDasharray="2 2" />

      {/* Feminine Islamic Arabesque Motif */}
      <path
        d="M50 25 C42 35 42 45 50 55 C58 45 58 35 50 25 Z"
        fill="url(#femaleRose)"
        stroke="url(#femaleGold)"
        strokeWidth="1"
      />
      <path
        d="M50 75 C42 65 42 55 50 45 C58 55 58 65 50 75 Z"
        fill="url(#femaleRose)"
        stroke="url(#femaleGold)"
        strokeWidth="1"
      />
      <path
        d="M25 50 C35 42 45 42 55 50 C45 58 35 58 25 50 Z"
        fill="url(#femaleRose)"
        stroke="url(#femaleGold)"
        strokeWidth="1"
      />
      <path
        d="M75 50 C65 42 55 42 45 50 C55 58 65 58 75 50 Z"
        fill="url(#femaleRose)"
        stroke="url(#femaleGold)"
        strokeWidth="1"
      />
      <circle cx="50" cy="50" r="4" fill="url(#femaleGold)" />
    </svg>
  );
};
