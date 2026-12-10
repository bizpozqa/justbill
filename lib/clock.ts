import { queryOne, query } from "./db";

/**
 * The platform has one shared "clock" row so the prototype can simulate
 * future dates (to test subscription expiry) without waiting for real time
 * to pass. All expiry / usage-period logic in the app reads time through
 * this function instead of calling `new Date()` directly.
 */
export async function platformNow(): Promise<Date> {
  const row = await queryOne<{ simulated_now: Date; is_simulated: boolean }>(
    `SELECT simulated_now, is_simulated FROM platform_clock WHERE id = 1`
  );
  if (!row) return new Date();
  return new Date(row.simulated_now);
}

export async function getClockState() {
  const row = await queryOne<{ simulated_now: Date; is_simulated: boolean }>(
    `SELECT simulated_now, is_simulated FROM platform_clock WHERE id = 1`
  );
  return {
    now: row ? new Date(row.simulated_now) : new Date(),
    isSimulated: row?.is_simulated ?? false,
  };
}

export async function setSimulatedClock(date: Date) {
  await query(
    `UPDATE platform_clock SET simulated_now = $1, is_simulated = true WHERE id = 1`,
    [date.toISOString()]
  );
}

export async function resetClockToReal() {
  await query(
    `UPDATE platform_clock SET simulated_now = now(), is_simulated = false WHERE id = 1`
  );
}

export async function advanceClockDays(days: number) {
  const current = await platformNow();
  const next = new Date(current.getTime() + days * 24 * 60 * 60 * 1000);
  await setSimulatedClock(next);
  return next;
}
