import React from 'react';

interface ShaletaLogoProps {
  className?: string;
  size?: 'sm' | 'md' | 'lg' | 'access' | 'splash';
  blend?: boolean;
}

export const ShaletaLogo: React.FC<ShaletaLogoProps> = ({
  className = '',
  size = 'md',
  blend = false,
}) => {
  const sizeClass =
    size === 'splash'
      ? 'w-80 h-80 max-w-[84vw]'
      : size === 'access'
        ? 'w-52 h-52'
        : size === 'lg'
          ? 'w-36 h-36'
          : size === 'sm'
            ? 'w-12 h-12'
            : 'w-20 h-20';

  return (
    <img
      src="/images/shaleta-logo.jpg"
      alt="Shaleta — Laura Griera"
      className={`${sizeClass} object-contain select-none ${blend ? 'mix-blend-multiply' : ''} ${className}`}
      draggable={false}
    />
  );
};
