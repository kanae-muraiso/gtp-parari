// Editor presentation only. No source changes or persisted flags.
export type FocusPanelMode = "view" | "edit" | null;
export type FocusPanelModes = {
  defaultMode: FocusPanelMode;
  showBoundaries: boolean;
  overrides: Record<string, FocusPanelMode>;
};
export function allFocusPanelModes(mode: FocusPanelMode): FocusPanelModes {
  return {defaultMode: mode, overrides: {}, showBoundaries:false};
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

/** Enter WYSWYG cleanly; repeating WYSWYG while all panels are already
 * in view toggles only the editor guide layer, not the panel modes. */
export function selectAllFocusPanelMode(state:FocusPanelModes,mode:FocusPanelMode,panelKeys:readonly string[],explicitBoundaries?:boolean):FocusPanelModes {
  if(explicitBoundaries!==undefined)return {...allFocusPanelModes(mode),showBoundaries:mode==="view"&&explicitBoundaries};
  if(mode==="view"&&state.defaultMode==="view"&&panelKeys.every(key=>focusPanelMode(state,key)==="view")){
    return {...state,showBoundaries:!state.showBoundaries};
  }
  return allFocusPanelModes(mode);
}
