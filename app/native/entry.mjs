import {Preferences} from '@capacitor/preferences';
import {STORAGE_KEY} from '../dist/journal-storage.mjs?v=0.10.0';

let raw, readFailed = false;
try {
  ({value: raw} = await Preferences.get({key: STORAGE_KEY}));
} catch {
  readFailed = true;
}

let writes = Promise.resolve();
window.StrideNativeStorage = {
  raw,
  readFailed,
  save(value) {
    writes = writes.catch(() => {}).then(() => Preferences.set({key: STORAGE_KEY, value}));
    return writes;
  },
};

await import('../dist/app.mjs?v=0.10.0');
