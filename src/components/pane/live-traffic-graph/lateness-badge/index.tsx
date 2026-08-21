import { LatenessLevel, latenessLevel } from '../../../../util/lateness.ts';

/**
 * Colour is the level, the number is the magnitude, and the unit is implicit — the pill this sits in has no
 * room to spell "min", and the `aria-label` carries it for anyone who cannot see the colour.
 */
const BADGE_CLASS = 'shrink-0 rounded-full px-1.5 text-xs font-semibold leading-tight tabular-nums';

/**
 * Both levels are ringed, so the two read as one badge in two states — but the ring colour is picked per
 * fill, because a single colour cannot do the job for both.
 *
 * A ring sits *outside* the badge, between it and the SL blue pill, so it has two neighbours to contrast
 * with. White works on red — two saturated mid-darks that would otherwise abut — but on amber it only put a
 * pale blue hairline next to a light yellow, which is a third hue and no added definition. A dark ring
 * inverts that: strong against the amber, and it introduces no colour the badge does not already contain.
 * The same trick fails on red, where a dark ring would disappear into the dark blue behind it.
 */
const LEVEL_CLASS: Record<LatenessLevel, string> = {
  [LatenessLevel.AMBER]: 'bg-amber-400 text-amber-950 ring-1 ring-amber-950',
  [LatenessLevel.RED]: 'bg-red-500 text-white ring-1 ring-white/60',
};

type Props = {
  /** Whole minutes late. Only ever a value {@link latenessMinutes} has already approved for showing. */
  minutes: number;
}

/**
 * How late one vehicle is running, as a badge to sit inside its destination pill: `Västerhaninge (4)`.
 *
 * Its own component rather than inline JSX so that the legend can render the real thing rather than a picture
 * of it — the same discipline `legend-data.tsx` follows for the departures pane, and what stops a legend
 * drifting from the UI it describes.
 *
 * Whether a badge appears at all is not decided here. That rule lives in `util/lateness.ts` beside the
 * classification, since the pill's `aria-label` has to reach the same answer this does.
 */
export function LatenessBadge({ minutes }: Props) {
  return <span className={`${BADGE_CLASS} ${LEVEL_CLASS[latenessLevel(minutes)]}`}>{minutes}</span>;
}
