import React from 'react';

interface ShaletaLogoProps {
  className?: string;
  size?: 'sm' | 'md' | 'lg' | 'access' | 'splash';
  blend?: boolean;
}

export const ShaletaLogo: React.FC<ShaletaLogoProps> = ({
  className = '',
  size = 'md',
}) => {
  const sizeClass =
    size === 'splash'
      ? 'w-60 max-w-[74vw] h-auto'
      : size === 'access'
        ? 'w-44 h-auto'
        : size === 'lg'
          ? 'w-36 h-auto'
          : size === 'sm'
            ? 'w-10 h-auto'
            : 'w-24 h-auto';

  return (
    <img
      src="/images/shaleta-logo-transparent.png"
      alt="Shaleta — Laura Griera"
      className={`${sizeClass} object-contain select-none ${className}`}
      draggable={false}
    />
  );
};
