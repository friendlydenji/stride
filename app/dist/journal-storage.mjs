export const STORAGE_KEY = 'stride-training-v2';
export const RECOVERY_KEY = STORAGE_KEY + ':recovery';

function parse(raw, validate) {
  try {
    const journal = JSON.parse(raw);
    return journal && !validate(journal) ? journal : null;
  } catch {
    return null;
  }
}

export function openJournal(browser, native, validate) {
  let browserRaw, archived, browserUnavailable = false;
  try {
    browserRaw = browser.getItem(STORAGE_KEY);
    archived = browser.getItem(RECOVERY_KEY);
  } catch {
    browserUnavailable = true;
  }
  const sources = [browserRaw, native?.raw];
  const candidates = sources.map(raw => parse(raw, validate));
  const revisionOf = row => Number.isSafeInteger(row?.revision) && row.revision >= 0 ? row.revision : 0;
  const state = candidates.filter(Boolean).sort((a, b) => revisionOf(b) - revisionOf(a))[0];
  const damaged = [...new Set(sources.filter((raw, i) => raw != null && !candidates[i]))];
  const priorRecovery = archived ? archived.split('\n--- Stride storage recovery ---\n') : [];
  const recovery = [...new Set([...priorRecovery, ...damaged])];
  let revision = revisionOf(state);
  let newestWrite = 0;

  return {
    state,
    recovery,
    status: damaged.length ? 'A saved journal could not be read. Download its recovery copy before restoring a backup.'
      : browserUnavailable || native?.readFailed ? 'A storage location could not be read. Export a backup to keep your journal.'
      : candidates[1] && state === candidates[0] && revision > revisionOf(candidates[1])
        ? 'Recovered the latest journal from browser storage.' : '',
    save(journal, report) {
      const update = ++newestWrite;
      journal.revision = ++revision;
      const raw = JSON.stringify(journal);
      let browserSaved = false, archivedSafely = !recovery.length;
      try {
        if (recovery.length) browser.setItem(RECOVERY_KEY, recovery.join('\n--- Stride storage recovery ---\n'));
        archivedSafely = true;
        browser.setItem(STORAGE_KEY, raw);
        browserSaved = true;
      } catch {
        // Preserve damaged records if a recovery copy cannot be written.
      }
      if (!native || (damaged.length && !archivedSafely) || native.readFailed && !native.raw) {
        report(browserSaved ? (native ? 'Saved in browser storage. Native storage was unavailable.' : '')
          : 'Journal changes are in memory. Download a backup before leaving.');
        return;
      }
      report(browserSaved ? 'Saving a copy to native storage…' : 'Saving to native storage…');
      native.save(raw).then(
        () => { if (update === newestWrite) report(''); },
        () => { if (update === newestWrite) report(browserSaved
          ? 'Native save failed. Your latest journal is in browser storage. You can export a backup.'
          : 'Journal changes are in memory. Download a backup before leaving.'); },
      );
    },
  };
}
