import { LiveVehicle } from "../types/backend.ts";

/**
 * How late a vehicle has to be running before the schematic says anything about it, and how loudly.
 *
 * Both numbers are display constants, not settings and not columns: three modes times two thresholds is six
 * knobs nobody tunes twice, and getting one wrong is cheap and reversible. They come from one weekday-morning
 * snapshot of SL's own measurements (2026-08-20, `scripts/rt_tripupdates.py` in the backend): at 3 minutes,
 * 15% of trains and 7% of buses are marked and no metro is, which is visible without painting the line. At 5
 * minutes nothing at all was marked, which says nothing.
 */
const AMBER_FROM_MINUTES = 3;
const RED_FROM_MINUTES = 10;

export enum LatenessLevel {
  AMBER,
  RED
}

/**
 * How many whole minutes late this vehicle is running, or null when nothing should be said about it.
 *
 * Null covers four separate cases, and the first is the one worth remembering:
 *
 * - **The delay was not measured.** `delaySeconds` is null when nothing could be worked out, and that is a
 *   different thing from a measured zero. Never treat the two alike.
 * - **The delay came from the geometry rather than from SL.** The geometric estimate carries a sawtooth
 *   that walks a vehicle across a threshold once per segment, which reads as a bug. The plan's own
 *   conclusion: prefer not badging a fallback-sourced delay at all over damping it with hysteresis. SL's
 *   measurement needs no damping — it only changes when a vehicle passes a stop, so it is a step function
 *   that holds for minutes.
 * - **The vehicle is running early.** Buses genuinely do, by up to a couple of minutes, but a negative
 *   number answers a question nobody watching this view is asking, and it is read against a timetable the
 *   viewer does not know by heart.
 * - **It is less than {@link AMBER_FROM_MINUTES} late.** A trickle of "+1" markers is noise.
 *
 * Rounded rather than truncated, so the number shown and the threshold that admitted it always agree — with
 * truncation a vehicle 2:50 late would round to 3 for display but fail a 3-minute test, or show a "2".
 */
export function latenessMinutes(vehicle: LiveVehicle): number | null {
  if (vehicle.delaySeconds === null || vehicle.delaySeconds === undefined) {
    return null;
  }
  if (vehicle.delaySource !== "TRIP_UPDATES") {
    return null;
  }
  const minutes = Math.round(vehicle.delaySeconds / 60);
  return minutes >= AMBER_FROM_MINUTES ? minutes : null;
}

export function latenessLevel(minutes: number): LatenessLevel {
  return minutes >= RED_FROM_MINUTES ? LatenessLevel.RED : LatenessLevel.AMBER;
}

/** How the delay is spoken, for the pill's `aria-label` — where the unit the badge leaves implicit belongs. */
export function latenessLabel(minutes: number): string {
  return `${minutes} ${minutes === 1 ? 'minut' : 'minuter'} försenad`;
}
