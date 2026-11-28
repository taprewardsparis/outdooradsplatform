import { DEFAULT_SETTINGS, resolveSettings, type Settings } from "@oap/domain";

/**
 * Settings come from @oap/domain defaults. For testing only, any numeric setting can be overridden
 * in the URL, e.g. `?slotSeconds=3`. From Day 3 the server supplies settings in the ad package.
 */
export function loadSettings(): Settings {
  const params = new URLSearchParams(window.location.search);
  const overrides: Partial<Record<keyof Settings, number>> = {};
  for (const key of Object.keys(DEFAULT_SETTINGS) as (keyof Settings)[]) {
    const v = params.get(key);
    if (v !== null && v !== "" && !Number.isNaN(Number(v))) overrides[key] = Number(v);
  }
  try {
    return resolveSettings(overrides);
  } catch {
    return resolveSettings();
  }
}
