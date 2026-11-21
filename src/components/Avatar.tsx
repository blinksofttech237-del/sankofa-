import { useState, type ImgHTMLAttributes } from 'react';
import { cx, initials } from '../lib/utils';

interface AvatarProps {
  src?: string | null;
  name: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  online?: boolean;
  className?: string;
  imgProps?: ImgHTMLAttributes<HTMLImageElement>;
}

export function Avatar({ src, name, size = 'md', online, className, imgProps }: AvatarProps) {
  const [failed, setFailed] = useState(false);
  return (
    <span className={cx('avatar', `avatar-${size}`, className)}>
      {src && !failed ? (
        <img src={src} alt={name} onError={() => setFailed(true)} loading="lazy" {...imgProps} />
      ) : (
        <span className="avatar-fallback" aria-hidden="true">
          {initials(name)}
        </span>
      )}
      {online && <span className="avatar-online" aria-label="En ligne" />}
    </span>
  );
}
