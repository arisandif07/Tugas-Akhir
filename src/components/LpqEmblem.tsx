import React from 'react';

interface LpqEmblemProps {
  className?: string;
}

/**
 * Lambang resmi institusi LPQ / BADKO bergaya perisai hijau-emas.
 */
export const LpqEmblem: React.FC<LpqEmblemProps> = ({ className = 'h-10 w-10' }) => {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Perisai luar */}
      <path
        d="M32 4L56 14V32C56 46.5 45.6 56.8 32 60C18.4 56.8 8 46.5 8 32V14L32 4Z"
        fill="#14532d"
        stroke="#eab308"
        strokeWidth="2.5"
      />
      {/* Perisai dalam */}
      <path
        d="M32 9.5L50.5 17.3V31.8C50.5 43.2 42.3 51.6 32 54.4C21.7 51.6 13.5 43.2 13.5 31.8V17.3L32 9.5Z"
        fill="#166534"
        stroke="#fde047"
        strokeWidth="1.2"
      />
      {/* Bintang */}
      <path
        d="M32 14.5L33.9 19.2L38.9 19.5L35 22.7L36.3 27.6L32 24.9L27.7 27.6L29 22.7L25.1 19.5L30.1 19.2L32 14.5Z"
        fill="#fde047"
      />
      {/* Kitab terbuka */}
      <path
        d="M19 32.5C23 30.5 28 31 32 34C36 31 41 30.5 45 32.5V43.5C41 41.8 36 42.2 32 45C28 42.2 23 41.8 19 43.5V32.5Z"
        fill="#ffffff"
        stroke="#fde047"
        strokeWidth="1.4"
      />
      <line x1="32" y1="34" x2="32" y2="45" stroke="#15803d" strokeWidth="1.5" />
      {/* Pita dasar */}
      <path
        d="M21 47.5H43L40.5 51.5H23.5L21 47.5Z"
        fill="#eab308"
      />
    </svg>
  );
};

export const BrandWordmark: React.FC = () => (
  <div className="flex items-center gap-2.5 select-none">
    <LpqEmblem className="h-7 w-7 shrink-0" />
    <div className="leading-none">
      <span className="block text-sm font-bold tracking-tight text-slate-900">
        BADKO LPQ
      </span>
      <span className="mt-0.5 block text-[11px] font-medium text-slate-500">
        Kec. Petarukan
      </span>
    </div>
  </div>
);
