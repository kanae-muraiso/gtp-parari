// 2026-12-21 JST — fixed inline UI icons, inheriting the button text color and size.
import {normalizeButtonIcon,type ButtonIconName} from "./buttonIcon";

const ICON_PATHS:Record<ButtonIconName,string>={
 "arrow-right":"M4 12h15m-6-6 6 6-6 6",
 "external-link":"M13 5h6v6m0-6-9 9M19 14v5H5V5h5",
 book:"M12 5v15M12 7c-3-2-6-3-10-2v14c4-1 7 0 10 1 3-1 6-2 10-1V5c-4-1-7 0-10 2Z",
 download:"M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5",
 mail:"M3 5h18v14H3zM3 6l9 7 9-7",
 phone:"M5 3h4l2 5-3 2c2 4 3 5 7 7l2-3 5 2v4c0 2-3 2-5 1C9 19 5 15 3 7 2 5 3 3 5 3Z",
 cart:"M2 4h3l3 12h11l3-9H6M10 20h.01M18 20h.01",
 calendar:"M4 5h16v16H4zM8 3v4m8-4v4M4 10h16",
 play:"M7 4l14 8-14 8Z",
 check:"M4 12l5 5L20 6",
 info:"M12 10v7m0-10h.01M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Z",
 "map-pin":"M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 1 1 16 0ZM12 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z",
 home:"M3 11l9-8 9 8M5 10v11h5v-7h4v7h5V10",
 file:"M5 3h9l5 5v13H5zM14 3v6h5M8 13h8m-8 4h8",
};
export function ButtonIcon({name}:{name:unknown}){
 const icon=normalizeButtonIcon(name);
 if(!icon)return null;
 return <svg data-button-icon={icon} aria-hidden="true" focusable="false" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="shrink-0">
   <path d={ICON_PATHS[icon]}/>
 </svg>;
}
