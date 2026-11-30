import { FLAG_RED, FLAG_GOLD, FLAG_WIDTH, FLAG_HEIGHT, flagStars, starPoints } from './flag-art.js';

/** 界面里的五星红旗，纯装饰。 */
export function FiveStarFlag({ className = 'gn-flag' }) {
  return (
    <svg className={className} viewBox={`0 0 ${FLAG_WIDTH} ${FLAG_HEIGHT}`} aria-hidden="true" focusable="false">
      <rect width={FLAG_WIDTH} height={FLAG_HEIGHT} fill={FLAG_RED} />
      {flagStars().map((star, i) => (
        <polygon
          key={i}
          fill={FLAG_GOLD}
          points={starPoints(star.cx, star.cy, star.r, star.rot)
            .map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`)
            .join(' ')}
        />
      ))}
    </svg>
  );
}
