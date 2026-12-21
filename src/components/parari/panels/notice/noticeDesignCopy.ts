import type { UiLocale } from "@/lib/parari/i18n/locale";
type Copy = [
  design: string, titleSize: string, textSize: string, align: string, left: string, center: string, right: string,
  icon: string, none: string, info: string, tip: string, warning: string, important: string, reference: string, check: string,
  divider: string, off: string, on: string, reset: string
];
export const noticeDesignCopy: Record<UiLocale, Copy> = {
  ja: ["デザイン","タイトルの文字サイズ","本文の文字サイズ","タイトルの揃え","左揃え","中央揃え","右揃え","アイコン","なし","補足情報","ヒント","注意","重要","参考","チェック","区切り線","なし","あり","文字・アイコン設定を標準に戻す"],
  en: ["Design","Title text size","Body text size","Title alignment","Left","Center","Right","Icon","None","Information","Tip","Caution","Important","Reference","Check","Divider","Off","On","Reset text and icon settings"],
  ko: ["디자인","제목 글자 크기","본문 글자 크기","제목 정렬","왼쪽","가운데","오른쪽","아이콘","없음","정보","팁","주의","중요","참고","체크","구분선","없음","있음","문자 및 아이콘 설정 초기화"],
  "zh-CN": ["设计","标题字号","正文字号","标题对齐","左对齐","居中","右对齐","图标","无","信息","提示","注意","重要","参考","勾选","分隔线","无","有","重置文字及图标设置"],
  "zh-TW": ["設計","標題字級","正文字級","標題對齊","靠左","置中","靠右","圖示","無","資訊","提示","注意","重要","參考","勾選","分隔線","無","有","重設文字及圖示設定"],
  es: ["Diseño","Tamaño del título","Tamaño del texto","Alineación del título","Izquierda","Centro","Derecha","Icono","Ninguno","Información","Consejo","Precaución","Importante","Referencia","Marca","Separador","No","Sí","Restablecer texto e iconos"],
  "pt-BR": ["Design","Tamanho do título","Tamanho do texto","Alinhamento do título","Esquerda","Centro","Direita","Ícone","Nenhum","Informação","Dica","Atenção","Importante","Referência","Marca","Divisor","Não","Sim","Redefinir texto e ícones"],
  de: ["Design","Titelgröße","Textgröße","Titelausrichtung","Links","Mitte","Rechts","Symbol","Keins","Information","Tipp","Achtung","Wichtig","Referenz","Häkchen","Trennlinie","Aus","An","Text- und Symboleinstellungen zurücksetzen"],
  fr: ["Style","Taille du titre","Taille du texte","Alignement du titre","Gauche","Centre","Droite","Icône","Aucune","Information","Astuce","Attention","Important","Référence","Coche","Séparateur","Non","Oui","Réinitialiser le texte et les icônes"],
  it: ["Design","Dimensione del titolo","Dimensione del testo","Allineamento del titolo","Sinistra","Centro","Destra","Icona","Nessuna","Informazione","Suggerimento","Attenzione","Importante","Riferimento","Spunta","Separatore","No","Sì","Ripristina testo e icone"],
};
