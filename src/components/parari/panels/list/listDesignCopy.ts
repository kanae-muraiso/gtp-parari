// 2026-12-22 JST — LIST design settings and legacy color presets in ten UI locales.
import type { UiLocale } from "@/lib/parari/i18n/locale";
type Copy = {
  spacing: string; spacings: [string, string, string]; textSize: string; titleSize: string; reset: string;
  colors: [string, string, string, string, string, string, string, string, string];
};
export const listDesignCopy: Record<UiLocale, Copy> = {
  ja: { spacing:"項目間の余白", spacings:["狭い","標準","広い"], textSize:"本文の文字サイズ", titleSize:"タイトルの文字サイズ", reset:"余白・文字サイズを標準に戻す", colors:["標準","白","黄","水色","緑","赤","青","グレー","濃いグレー"] },
  en: { spacing:"Item spacing", spacings:["Compact","Standard","Wide"], textSize:"Item text size", titleSize:"Title text size", reset:"Reset spacing and sizes", colors:["Standard","White","Yellow","Cyan","Green","Red","Blue","Gray","Dark gray"] },
  ko: { spacing:"항목 간격", spacings:["좁게","표준","넓게"], textSize:"본문 글자 크기", titleSize:"제목 글자 크기", reset:"간격과 크기 초기화", colors:["표준","흰색","노랑","하늘색","초록","빨강","파랑","회색","짙은 회색"] },
  "zh-CN": { spacing:"项目间距", spacings:["紧凑","标准","宽松"], textSize:"正文字号", titleSize:"标题字号", reset:"重置间距和字号", colors:["标准","白色","黄色","青色","绿色","红色","蓝色","灰色","深灰色"] },
  "zh-TW": { spacing:"項目間距", spacings:["緊湊","標準","寬鬆"], textSize:"正文字級", titleSize:"標題字級", reset:"重設間距與字級", colors:["標準","白色","黃色","青色","綠色","紅色","藍色","灰色","深灰色"] },
  es: { spacing:"Espacio entre elementos", spacings:["Compacto","Estándar","Amplio"], textSize:"Tamaño del texto", titleSize:"Tamaño del título", reset:"Restablecer espacio y tamaños", colors:["Estándar","Blanco","Amarillo","Cian","Verde","Rojo","Azul","Gris","Gris oscuro"] },
  "pt-BR": { spacing:"Espaço entre itens", spacings:["Compacto","Padrão","Amplo"], textSize:"Tamanho do texto", titleSize:"Tamanho do título", reset:"Redefinir espaço e tamanhos", colors:["Padrão","Branco","Amarelo","Ciano","Verde","Vermelho","Azul","Cinza","Cinza escuro"] },
  de: { spacing:"Abstand zwischen Einträgen", spacings:["Kompakt","Standard","Weit"], textSize:"Textgröße", titleSize:"Titelgröße", reset:"Abstände und Größen zurücksetzen", colors:["Standard","Weiß","Gelb","Cyan","Grün","Rot","Blau","Grau","Dunkelgrau"] },
  fr: { spacing:"Espacement des éléments", spacings:["Compact","Standard","Large"], textSize:"Taille du texte", titleSize:"Taille du titre", reset:"Réinitialiser espacement et tailles", colors:["Standard","Blanc","Jaune","Cyan","Vert","Rouge","Bleu","Gris","Gris foncé"] },
  it: { spacing:"Spazio tra gli elementi", spacings:["Compatto","Standard","Ampio"], textSize:"Dimensione del testo", titleSize:"Dimensione del titolo", reset:"Ripristina spaziatura e dimensioni", colors:["Standard","Bianco","Giallo","Ciano","Verde","Rosso","Blu","Grigio","Grigio scuro"] },
};
