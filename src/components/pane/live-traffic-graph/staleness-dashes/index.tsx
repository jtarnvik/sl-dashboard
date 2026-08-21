/**
 * One 8×2px dash per whole minute the drawn position is old — the same mark `ScanningUnderline` slides back
 * and forth in the departures and deviations panes, held still.
 *
 * **The stillness is the meaning.** There, motion says work is in progress; here, a dash that does not move
 * says a position has not moved either. The two are in different views and never appear together, but "Om
 * vyn" has to name the difference, because someone who learned the sliding line first will otherwise read
 * this as something happening.
 *
 * A row rather than a stack: these are countable at a glance up to three, where stacked hairlines are not.
 */
const DASH_CLASS = 'h-0.5 w-2 rounded-full bg-white/70';

type Props = {
  /** Whole minutes of age, already capped. Only ever a value {@link stalenessDashes} has approved. */
  count: number;
}

export function StalenessDashes({ count }: Props) {
  return (
    <span className="mt-px flex gap-0.5" aria-hidden="true">
      {Array.from({ length: count }, (_, index) => <span key={index} className={DASH_CLASS} />)}
    </span>
  );
}
