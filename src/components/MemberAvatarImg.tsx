import React, { useState, useEffect } from 'react';

interface MemberAvatarImgProps {
  src?: string;
  alt: string;
  imgClassName: string;
  fallback: React.ReactNode;
}

/**
 * Renders a lazy-loaded member avatar image with exact caller-supplied styling
 * and seamlessly falls back to the provided default emblem if `src` is empty or fails to load.
 */
export const MemberAvatarImg: React.FC<MemberAvatarImgProps> = React.memo(({
  src,
  alt,
  imgClassName,
  fallback
}) => {
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [src]);

  if (!src || hasError) {
    return <>{fallback}</>;
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setHasError(true)}
      className={imgClassName}
    />
  );
});

MemberAvatarImg.displayName = 'MemberAvatarImg';
