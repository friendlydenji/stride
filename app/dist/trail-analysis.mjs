export const TERRAIN_RULES = Object.freeze({
  medianRadius: 2,
  resampleMetres: 10,
  elevationDeadBand: 3,
  gradeWindowMetres: 30,
  terrainGrade: 0.03,
  hikeGrade: 0.08,
  hikeSpeed: 1.8,
  hikeCadence: 68,
  sustainedClimbSec: 60,
  maxGrade: 0.45
});

const finite = Number.isFinite;
const round = (value, digits = 1) => finite(value) ? +value.toFixed(digits) : null;

function smooth(positioned) {
  return positioned.map((row, index) => {
    const radius = Math.min(TERRAIN_RULES.medianRadius, index, positioned.length - index - 1);
    const values = positioned.slice(index - radius, index + radius + 1)
      .map(point => point.ele).sort((a, b) => a - b);
    return { x: row.x, ele: values[radius] };
  });
}

function resample(rows) {
  const end = rows.at(-1).x;
  const spaced = [];
  let i = 0;
  for (let x = 0; x < end; x += TERRAIN_RULES.resampleMetres) {
    while (rows[i + 1].x <= x) i++;
    const [a, b] = [rows[i], rows[i + 1]];
    spaced.push({ x, ele: a.ele + (b.ele - a.ele) * (x - a.x) / (b.x - a.x) });
  }
  spaced.push(rows.at(-1));
  return spaced;
}

function elevationChanges(points, count) {
  const gain = new Array(count).fill(0);
  const loss = new Array(count).fill(0);
  let reference = points[0].ele;
  let previous = reference;
  let direction = 0;
  let index = 0;
  for (const point of points.slice(1)) {
    index++;
    const delta = point.ele - reference;
    if (Math.abs(delta) < TERRAIN_RULES.elevationDeadBand) continue;
    if (Math.sign(delta) !== direction) previous = reference;
    const change = point.ele - previous;
    (delta > 0 ? gain : loss)[index] += Math.abs(change);
    previous = reference = point.ele;
    direction = Math.sign(delta);
  }
  const remainder = points.at(-1).ele - reference;
  if (direction && Math.sign(remainder) === direction) {
    (direction > 0 ? gain : loss)[index] += Math.abs(remainder);
  }
  return { gain, loss };
}

// Each row represents the interval ending at that point. Unknown elevations break the profile.
export function elevationTrack(rows) {
  const result = rows.map(() => ({ grade: null, ele: null, gain: 0, loss: 0 }));
  let chunk = [];
  let covered = false;
  function closeChunk() {
    if (chunk.length >= 2 && chunk.at(-1).x > 0) {
      covered = true;
      const spaced = resample(smooth(chunk));
      const changes = elevationChanges(spaced, spaced.length);
      let nearest = 0, lo = 0, hi = 0, change = 0;
      for (const point of chunk) {
        while (nearest + 1 < spaced.length && spaced[nearest + 1].x <= point.x) nearest++;
        while (lo + 1 < spaced.length && spaced[lo + 1].x <= point.x - TERRAIN_RULES.gradeWindowMetres / 2) lo++;
        hi = Math.max(hi, nearest);
        while (hi + 1 < spaced.length && spaced[hi].x < point.x + TERRAIN_RULES.gradeWindowMetres / 2) hi++;
        const a = spaced[lo], b = spaced[hi];
        const item = result[point.index];
        const next = spaced[nearest + 1];
        item.ele = next ? spaced[nearest].ele + (next.ele - spaced[nearest].ele) *
          (point.x - spaced[nearest].x) / (next.x - spaced[nearest].x) : spaced[nearest].ele;
        if (b.x > a.x) item.grade = (b.ele - a.ele) / (b.x - a.x);
        while (change <= nearest) {
          item.gain += changes.gain[change];
          item.loss += changes.loss[change++];
        }
      }
    }
    chunk = [];
  }
  rows.forEach((row, index) => {
    if (!finite(row.ele) || row.breakBefore) closeChunk();
    if (!finite(row.ele)) return;
    const x = chunk.length ? chunk.at(-1).x + row.d : 0;
    if (chunk.length && x === chunk.at(-1).x) {
      result[index].ele = row.ele;
      return;
    }
    chunk.push({ x, ele: row.ele, index });
  });
  closeChunk();
  if (!covered) return null;
  return { rows: result, gain: result.reduce((sum, row) => sum + row.gain, 0), loss: result.reduce((sum, row) => sum + row.loss, 0) };
}

// Minetti et al. (2002), equation 3, doi:10.1152/japplphysiol.01177.2001.
export function runningCost(grade) {
  const limit = TERRAIN_RULES.maxGrade;
  const i = Math.max(-limit, Math.min(limit, grade));
  return ((((155.4 * i - 30.4) * i - 43.3) * i + 46.3) * i + 19.5) * i + 3.6;
}

export function flatEquivalentDistance(distance, grade) {
  return distance * runningCost(grade) / runningCost(0);
}

export function analyzeTerrain(rows, elevation) {
  if (!elevation) return null;
  const bins = Object.fromEntries(['climb', 'flat', 'descent', 'unknown'].map(key =>
    [key, { seconds: 0, hrSeconds: 0, hrSum: 0 }]));
  let hikeSec = 0, climbSec = 0, climbMetres = 0, sustainedSec = 0, sustainedMetres = 0;
  let gapSec = 0, effectiveMetres = 0, metres = 0;
  let gapHrSec = 0, gapHrSum = 0, gapHrMetres = 0;
  const closeClimb = () => {
    if (climbSec >= TERRAIN_RULES.sustainedClimbSec) {
      sustainedSec += climbSec;
      sustainedMetres += climbMetres;
    }
    climbSec = climbMetres = 0;
  };
  rows.forEach((row, index) => {
    const { grade, gain } = elevation.rows[index];
    metres += row.d;
    if (row.kind === 'stop' || !row.dt) {
      closeClimb();
      return;
    }
    const terrain = !finite(grade) ? 'unknown' : grade >= TERRAIN_RULES.terrainGrade ? 'climb' :
      grade <= -TERRAIN_RULES.terrainGrade ? 'descent' : 'flat';
    const bin = bins[terrain];
    bin.seconds += row.dt;
    if (finite(row.hr)) {
      bin.hrSeconds += row.dt;
      bin.hrSum += row.dt * row.hr;
    }
    if (terrain === 'climb') {
      climbSec += row.dt;
      climbMetres += gain;
    } else closeClimb();
    if (row.kind === 'hike') hikeSec += row.dt;
    if (row.kind === 'run' && finite(grade)) {
      const adjusted = flatEquivalentDistance(row.d, grade);
      gapSec += row.dt;
      effectiveMetres += adjusted;
      if (finite(row.hr)) {
        gapHrSec += row.dt;
        gapHrSum += row.hr * row.dt;
        gapHrMetres += adjusted;
      }
    }
  });
  closeClimb();
  const minutes = key => round(bins[key].seconds / 60);
  const hr = key => round(bins[key].hrSum / bins[key].hrSeconds, 0);
  return {
    gain: round(elevation.gain), loss: round(elevation.loss),
    climbMin: minutes('climb'), flatMin: minutes('flat'), descentMin: minutes('descent'),
    unknownMin: minutes('unknown'), hikeMin: round(hikeSec / 60),
    climbHr: hr('climb'), flatHr: hr('flat'), descentHr: hr('descent'),
    vam: round(sustainedMetres * 3600 / sustainedSec, 0),
    gapPace: round(gapSec / 60 / (effectiveMetres / 1000), 2),
    flatEfficiency: round(gapHrSec >= 300 ? gapHrMetres * 60 / gapHrSum : null, 2),
    kmEffort: round(metres / 1000 + elevation.gain / 100, 2)
  };
}
