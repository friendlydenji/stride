export const FORECAST_HORIZON = 7;
export const PERSONAL_MIN_RACES = 6;

export function raceEvidence(snapshots, benchmarks, {date, goal, baselineMethod}) {
  const rows = [];
  for (const row of snapshots || []) {
    if (row.raceDate >= date || row.goal !== goal || row.baselineMethod !== baselineMethod ||
        row.horizon !== FORECAST_HORIZON || !row.comparable || !Number.isFinite(row.personalMinutes)) continue;
    const actual = benchmarks.find(result => result.date === row.raceDate && Math.abs(result.distanceKm - row.distanceKm) < .01);
    if (!actual) continue;
    rows.push({
      raceDate: row.raceDate,
      actualMinutes: actual.timeMinutes,
      baselineError: Math.abs(row.baselineMinutes - actual.timeMinutes),
      personalError: Math.abs(row.personalMinutes - actual.timeMinutes),
    });
  }
  const mean = key => rows.length ? rows.reduce((sum,row) => sum + row[key],0) / rows.length : null;
  const mae = mean('personalError');
  const baselineMae = mean('baselineError');
  return {races: rows.length, mae, baselineMae, passed: rows.length >= PERSONAL_MIN_RACES && mae < baselineMae * .95, rows};
}

export function validateRaceSnapshots(rows) {
  if (rows == null) return null;
  if (!Array.isArray(rows) || rows.length > 500) return 'Invalid saved race forecasts.';
  const seen = new Set();
  for (const row of rows) {
    if (!row || !['5k','10k','hm','fm'].includes(row.goal) ||
        !/^\d{4}-\d{2}-\d{2}$/.test(row.raceDate) || !/^\d{4}-\d{2}-\d{2}$/.test(row.createdDate) ||
        !Number.isInteger(row.horizon) || row.horizon < 1 ||
        (Date.parse(row.raceDate) - Date.parse(row.createdDate)) / 86400000 !== row.horizon ||
        !Number.isFinite(row.distanceKm) || row.distanceKm <= 0 ||
        !Number.isFinite(row.baselineMinutes) || row.baselineMinutes <= 0 ||
        (row.personalMinutes !== null && (!Number.isFinite(row.personalMinutes) || row.personalMinutes <= 0)) ||
        !['vdot','race-volume-residual-1','race-volume-residual-2:volume','race-volume-residual-2:constant','race-volume-residual-2:constant-low-volume','race-volume-residual-2:volume-cap'].includes(row.baselineMethod) || typeof row.comparable !== 'boolean') return 'Invalid saved race forecast.';
    const id = [row.raceDate,row.goal,row.horizon].join(':');
    if (seen.has(id)) return 'Duplicate saved race forecast.';
    seen.add(id);
  }
  return null;
}
