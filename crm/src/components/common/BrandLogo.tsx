export interface BrandLogoProps {
  className?: string;
  showTagline?: boolean;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | 'custom';
  themeMode?: 'light' | 'dark' | 'blue' | 'auto';
  onClick?: () => void;
}

export interface BrandIconProps {
  className?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | 'custom';
  variant?: 'emblem' | 'squircle';
  onClick?: () => void;
}

const logoHeights = { xs: 'h-7', sm: 'h-10', md: 'h-12', lg: 'h-15', xl: 'h-20', custom: '' };
const heights = { xs: 'h-6', sm: 'h-8', md: 'h-10', lg: 'h-12', xl: 'h-16', custom: '' };
const widths = { xs: 'w-6', sm: 'w-8', md: 'w-10', lg: 'w-12', xl: 'w-16', custom: '' };

/** Exact approved artwork; never recolor or recreate the supplied vectors. */
export function BrandLogo({
  className = '',
  size = 'md',
  themeMode = 'dark',
  onClick,
}: BrandLogoProps) {
  const auto = themeMode === 'auto';
  const artwork = (dark: boolean, extra = '') => (
    <img
      src={`/brand/${dark ? 'logo-white' : 'logo-color'}.svg?v=20261203`}
      alt="Rise Up Roofing & Construction"
      className={`${size === 'custom' ? '' : `${logoHeights[size]} w-auto`} object-contain ${className} ${extra}`.trim()}
      draggable={false}
    />
  );
  const content = auto ? (
    <>
      {artwork(false, 'dark:hidden')}
      {artwork(true, 'hidden dark:block')}
    </>
  ) : (
    artwork(themeMode !== 'light')
  );
  return onClick ? (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center select-none"
      aria-label="Rise Up Roofing & Construction"
    >
      {content}
    </button>
  ) : (
    <span className="inline-flex items-center select-none">{content}</span>
  );
}

export function BrandIcon({ className = '', size = 'md', onClick }: BrandIconProps) {
  const content = (
    <img
      src="/brand/mark.svg?v=20261203"
      alt="Rise Up Roofing"
      draggable={false}
      className={`${size === 'custom' ? '' : `${heights[size]} ${widths[size]}`} object-contain ${className}`.trim()}
    />
  );
  return onClick ? (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center"
      aria-label="Rise Up Roofing"
    >
      {content}
    </button>
  ) : (
    <span className="inline-flex items-center">{content}</span>
  );
}
