import React, { useEffect, useState } from 'react';

export default function PremiumAvatar({
  src = '',
  fallback = '?',
  alt = '',
  premium = false,
  className = '',
  imageClassName = '',
  fallbackClassName = '',
  onClick,
}) {
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => setImageFailed(false), [src]);

  const avatar = src && !imageFailed ? (
    <img
      src={src}
      alt={alt}
      onError={() => setImageFailed(true)}
      className={`h-full w-full rounded-full object-cover ${imageClassName}`}
    />
  ) : (
    <span className={`flex h-full w-full items-center justify-center rounded-full ${fallbackClassName}`}>
      {fallback}
    </span>
  );

  return (
    <span
      className={`relative inline-flex shrink-0 rounded-full ${premium ? 'bg-[#F5B301] p-[3px]' : ''} ${className}`}
      style={{ aspectRatio: '1 / 1' }}
      onClick={onClick}
    >
      {premium ? (
        <span className="block h-full w-full overflow-hidden rounded-full">{avatar}</span>
      ) : avatar}
      {premium && (
        <span className="absolute bottom-0 right-0 z-10 h-[34%] w-[34%] rounded-full">
          <img src="/premium-badge.svg" alt="" aria-hidden="true" className="block h-full w-full rounded-full" />
        </span>
      )}
    </span>
  );
}
