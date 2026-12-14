import { useId } from 'react';
import { starFills } from '../lib/rating';

/** A five-pointed star in a 16×16 box. */
const STAR =
  'M8 1.2l2.06 4.18 4.61.67-3.34 3.25.79 4.59L8 11.74l-4.12 2.15.79-4.59L1.33 6.05l4.61-.67Z';

/**
 * A score as five stars, drawn rather than typed.
 *
 * There is no half-star character a font can be counted on to have, so a
 * half is a whole star clipped down the middle. The number stays in the
 * label, which is what a screen reader reads out.
 */
export function Stars({ score }: { score: number }) {
  const fills = starFills(score);
  const id = useId().replace(/:/g, '');
  // The label has to agree with the shapes, so it comes off the rounded
  // fills rather than the raw score: 95 draws five stars and must say five.
  const outOf5 = fills.reduce((a, b) => a + b, 0);

  return (
    <svg
      className="stars"
      viewBox="0 0 84 16"
      role="img"
      aria-label={`${outOf5.toFixed(1)} out of 5`}
    >
      <defs>
        {fills.map((f, i) =>
          f === 0.5 ? (
            <clipPath key={i} id={`${id}-${i}`}>
              <rect x="0" y="0" width="8" height="16" />
            </clipPath>
          ) : null
        )}
      </defs>
      {fills.map((f, i) => (
        <g key={i} transform={`translate(${i * 17} 0)`}>
          <path d={STAR} className="star-empty" />
          {f === 1 && <path d={STAR} className="star-full" />}
          {f === 0.5 && <path d={STAR} className="star-full" clipPath={`url(#${id}-${i})`} />}
        </g>
      ))}
    </svg>
  );
}
