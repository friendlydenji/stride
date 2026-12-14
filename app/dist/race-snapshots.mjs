export const FORECAST_HORIZON = 7;
export const PERSONAL_PRIOR_RACES = 12;
const MAX_RACE_RESIDUAL = Math.log(1.20);
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
export const MAX_VALIDATION_HORIZON = 14;
export const baselineVersion = method => typeof method==='string' ? method.split(':',1)[0] : '';
const versions = ['vdot','race-volume-residual-1','race-volume-residual-2'];
const variants = ['volume','constant','constant-low-volume','volume-cap'];

function validBaseline(row) {
  const [version,variant,...extra] = typeof row.baselineMethod==='string' ? row.baselineMethod.split(':') : [];
  return versions.includes(version) && !extra.length &&
    (variant===undefined || version==='race-volume-residual-2' && variants.includes(variant)) &&
    (row.baselineVariant==null || version==='race-volume-residual-2' &&
      variants.includes(row.baselineVariant) && (variant===undefined || variant===row.baselineVariant));
}

export function raceEvidence(snapshots, benchmarks, {date, goal, baselineMethod}) {
  const rows = [];
  const seen = new Set();
  const ordered = [...(snapshots || [])].sort((a,b) =>
    Math.abs(a.horizon-FORECAST_HORIZON)-Math.abs(b.horizon-FORECAST_HORIZON) || a.horizon-b.horizon);
  for (const row of ordered) {
    if (row.raceDate >= date || row.goal !== goal || baselineVersion(row.baselineMethod) !== baselineVersion(baselineMethod) ||
        (row.horizon < 1 || row.horizon > MAX_VALIDATION_HORIZON || seen.has(row.raceDate)) || !row.comparable || !Number.isFinite(row.baselineMinutes) || row.baselineMinutes<=0) continue;
    const actual = benchmarks.find(result => result.date === row.raceDate && Math.abs(result.distanceKm - row.distanceKm) < .01);
    if (!actual || !Number.isFinite(actual.timeMinutes) || actual.timeMinutes<=0 || actual.availableDate>date) continue;
    seen.add(row.raceDate);
    rows.push({
      raceDate: row.raceDate,
      actualMinutes: actual.timeMinutes,
      baselineError: Math.abs(row.baselineMinutes - actual.timeMinutes),
      logResidual: clamp(Math.log(actual.timeMinutes / row.baselineMinutes), -MAX_RACE_RESIDUAL, MAX_RACE_RESIDUAL),
    });
  }
  const weight = rows.length/(rows.length+PERSONAL_PRIOR_RACES);
  const shift = rows.reduce((sum,row)=>sum+row.logResidual,0)/(rows.length+PERSONAL_PRIOR_RACES);
  return {races:rows.length, weight, factor:clamp(Math.exp(shift),.95,1.05), rows};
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
        !validBaseline(row) || typeof row.comparable !== 'boolean') return 'Invalid saved race forecast.';
    const id = [row.raceDate,row.goal,row.horizon].join(':');
    if (seen.has(id)) return 'Duplicate saved race forecast.';
    seen.add(id);
  }
  return null;
}
