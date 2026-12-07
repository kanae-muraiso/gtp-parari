// Public product catalog. UI extension installation is independent from this list.
// Add a tool only when its landing page and membership entry are implemented.
export const extensionCatalog = [
 { id:"video-mixer", name:"VIDEO MIXER", path:"/video-mixer", ogp:"/ogp/video-mixer-ogp.jpg", alt:"VIDEO MIXER by PARARI — two videos, one rhythm", description:{ja:"2本の動画を音楽に合わせて同期・合成し、MP4に書き出せます。",en:"Sync two videos to one soundtrack and export a combined MP4."}, languages:["ja","en"] },
 { id:"lecture", name:"LECTURE", path:"/lecture", ogp:"/lecture/opengraph-image", alt:"LECTURE by PARARI — slides, audio and notes", description:{ja:"講義動画からスライドと音声を抽出。メモを取りながら自分のペースで復習できます。",en:"Extract slides and audio from lectures, add notes and review at your own pace."}, languages:["ja","en"] },
] as const;
