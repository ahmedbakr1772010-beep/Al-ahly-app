import React, {useState} from 'react';
import {AhlyEmblem} from './ClubBadge';

interface SafeImageProps {
  src?: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
}

export const SafeImage: React.FC<SafeImageProps> = ({
  src,
  alt,
  className = '',
  fallbackLabel,
}) => {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`relative flex flex-col items-center justify-center bg-gradient-to-br from-[#231012] via-[#1B1B20] to-[#111114] text-white/85 p-6 text-center ${className}`}
        role="img"
        aria-label={alt}
      >
        <AhlyEmblem size={42} className="opacity-85 mb-2" />
        {fallbackLabel && (
          <span className="text-xs font-medium text-white/75 line-clamp-2 max-w-[220px]">
            {fallbackLabel}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};
