import { LiveVehicle } from "../types/backend.ts";

/**
 * How old a drawn position may be before the schematic admits it, and how far the admission goes.
 *
 * One dash per whole minute, capped: past three, nobody counts dashes, and the difference between "four
 * minutes old" and "six minutes old" changes nothing for the person looking.
 */
const DASH_FROM_SECONDS = 60;
const MAX_DASHES = 3;

/**
 * How many staleness dashes to draw under a vehicle's destination, 0 for none.
 *
 * **This is a statement of fact, not a warning.** The dashes say how old the drawn position is — nothing
 * more. That distinction is what makes the whole idea work: an earlier design tried to mark positions as
 * *unhealthy* past a threshold, and no such threshold exists, because measured position age runs
 * continuously from ten seconds to five minutes with no gap in it. Read as uncertainty rather than as
 * alarm, the same behaviour becomes correct — a train mid-section really is drawn less precisely than one
 * at a platform, and the marker appearing there is the truth rather than a false positive.
 *
 * Nothing is shown for a vehicle standing at a stop, however long its position has been unchanged: a
 * dwelling vehicle repeats its coordinates because it is not moving, and its drawn position is then the
 * most accurate it ever gets. Without that exclusion the marker would be at its loudest exactly where the
 * truth is best known — at a terminus, where a vehicle can sit for ten minutes.
 *
 * No per-mode rule, deliberately. Buses report live GPS every couple of seconds and so never reach a
 * minute; trains and the metro do. The data draws the distinction on its own, and a mode that changes
 * behaviour needs no code change here.
 */
export function stalenessDashes(vehicle: LiveVehicle, now: number): number {
  if (!vehicle.observedAt || vehicle.atStop) {
    return 0;
  }
  const ageSeconds = now / 1000 - vehicle.observedAt;
  return Math.min(Math.floor(ageSeconds / DASH_FROM_SECONDS), MAX_DASHES);
}

/** How the age is spoken, for the pill's `aria-label` — the dashes carry no text of their own. */
export function stalenessLabel(dashes: number): string {
  return dashes >= MAX_DASHES
    ? `positionen ${MAX_DASHES} minuter gammal eller mer`
    : `positionen ${dashes} ${dashes === 1 ? 'minut' : 'minuter'} gammal`;
}
