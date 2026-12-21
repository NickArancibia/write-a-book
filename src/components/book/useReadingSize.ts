import { useState } from "react";
import { StorageKey, readSetting, writeSetting } from "../../lib/settings";

/** px */
const SIZES = [12, 14, 16, 18, 20, 22, 24, 28, 32];
const DEFAULT_STEP = SIZES.indexOf(18);

/** Letter size in the reading view, remembered across sessions. */
export function useReadingSize() {
  const [step, setStep] = useState(() => {
    const saved = SIZES.indexOf(Number(readSetting(StorageKey.ReadingSize)));
    return saved === -1 ? DEFAULT_STEP : saved;
  });
  const go = (next: number) => {
    if (SIZES[next] === undefined) return;
    writeSetting(StorageKey.ReadingSize, String(SIZES[next]));
    setStep(next);
  };
  return {
    value: SIZES[step],
    canShrink: step > 0,
    canGrow: step < SIZES.length - 1,
    shrink: () => go(step - 1),
    grow: () => go(step + 1),
  };
}
