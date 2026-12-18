import React from 'react';

export type AppLogoSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

interface AppLogoProps {
  size?: AppLogoSize;
  className?: string;
  alt?: string;
}

const SIZE_CLASSES: Record<AppLogoSize, string> = {
  xs: 'w-8 h-8 rounded-[9px]',
  sm: 'w-10 h-10 rounded-[11px]',
  md: 'w-12 h-12 rounded-[13px]',
  lg: 'w-16 h-16 rounded-[18px]',
  xl: 'w-20 h-20 sm:w-24 sm:h-24 rounded-[22px]',
};

/**
 * Renders the user's official neon open-book & question-mark logo asset,
 * zoomed cleanly onto the rounded-square emblem so outer margins and corner marks stay cropped.
 */
export const AppLogo: React.FC<AppLogoProps> = ({
  size = 'md',
  className = '',
  alt = 'JEE Master PYQ Library 2027 Logo',
}) => {
  return (
    <span
      className={`inline-flex items-center justify-center overflow-hidden bg-[#16296b] shadow-md ring-1 ring-sky-400/40 shrink-0 ${SIZE_CLASSES[size]} ${className}`}
    >
      <img
        src="/assets/aistudio/1797337970068_d2b4a5fc.png"
        alt={alt}
        draggable={false}
        className="w-full h-full object-cover object-center scale-[1.52] select-none"
      />
    </span>
  );
};
