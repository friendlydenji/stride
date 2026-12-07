export const timerKey = (date, session = 'main') => date + ':' + session;

export function migrateTimer(state) {
  const old = state.timer;
  if (old?.date && Number.isFinite(old.startedAt) && Number.isFinite(old.elapsed)) {
    state.timers ??= {};
    state.timers[timerKey(old.date)] ??= {startedAt: old.startedAt, elapsed: old.elapsed, paused: old.paused};
  }
  delete state.timer;
}

export function elapsedTimer(timer, now = Date.now()) {
  if (!Number.isFinite(timer?.elapsed) || !Number.isFinite(timer?.startedAt)) return 0;
  return Math.max(0, timer.elapsed + (timer.paused ? 0 : now - timer.startedAt));
}

export function timerText(timer, now) {
  const seconds = Math.floor(elapsedTimer(timer, now) / 1000);
  return String(Math.floor(seconds / 60)).padStart(2, '0') + ':' + String(seconds % 60).padStart(2, '0');
}

export function toggleTimer(timer, now = Date.now()) {
  if (!timer) return {elapsed: 0, startedAt: now, paused: false};
  if (timer.paused) return {...timer, startedAt: now, paused: false};
  return {...timer, elapsed: elapsedTimer(timer, now), paused: true};
}
