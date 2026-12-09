// Editor presentation only. No source changes or persisted flags.
export type FocusPanelMode = "view" | "edit" | null;
export type FocusPanelModes = {
  defaultMode: FocusPanelMode;
  overrides: Record<string, FocusPanelMode>;
};
export function allFocusPanelModes(mode: FocusPanelMode): FocusPanelModes {
  return {defaultMode: mode, overrides: {}};
}
export function focusPanelMode(state: FocusPanelModes, key: string): FocusPanelMode {
  return state.overrides[key] === undefined ? state.defaultMode : state.overrides[key];
}
export function overrideFocusPanelMode(state: FocusPanelModes, key: string, mode: FocusPanelMode): FocusPanelModes {
  const overrides={...state.overrides};
  if (mode === state.defaultMode) delete overrides[key];
  else overrides[key]=mode;
  return {...state,overrides};
}
