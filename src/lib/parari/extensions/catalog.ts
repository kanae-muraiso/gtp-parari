// Public product catalog. UI extension installation is independent from this list.
// Add a tool only when its landing page and membership entry are implemented.
export const extensionCatalog = [
 { id:"video-mixer", name:"VIDEO MIXER", path:"/video-mixer", ogp:"/ogp/video-mixer-ogp.jpg", alt:"VIDEO MIXER by PARARI — two videos, one rhythm", languages:["ja","en"] },
 { id:"lecture", name:"LECTURE", path:"/lecture", ogp:"/lecture/opengraph-image", alt:"LECTURE by PARARI — slides, audio and notes", languages:["ja"] },
] as const;
