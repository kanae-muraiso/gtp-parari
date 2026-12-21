// 2026-12-21 JST — localized names in the same order as BUTTON_ICONS.
import type {UiLocale} from "@/lib/parari/i18n/locale";
type Copy=[icon:string,none:string,position:string,left:string,right:string,names:[string,string,string,string,string,string,string,string,string,string,string,string,string,string]];
export const buttonIconCopy:Record<UiLocale,Copy>={
 ja:["アイコン","なし","アイコン位置","左","右",["矢印","外部リンク","本","ダウンロード","メール","電話","ショッピングカート","カレンダー","再生","チェック","情報","地図・場所","ホーム","ファイル"]],
 en:["Icon","None","Icon position","Left","Right",["Arrow","External link","Book","Download","Email","Phone","Shopping cart","Calendar","Play","Check","Information","Location","Home","File"]],
 ko:["아이콘","없음","아이콘 위치","왼쪽","오른쪽",["화살표","외부 링크","책","다운로드","이메일","전화","장바구니","달력","재생","체크","정보","위치","홈","파일"]],
 "zh-CN":["图标","无","图标位置","左","右",["箭头","外部链接","书籍","下载","邮件","电话","购物车","日历","播放","勾选","信息","地点","首页","文件"]],
 "zh-TW":["圖示","無","圖示位置","左","右",["箭頭","外部連結","書籍","下載","郵件","電話","購物車","行事曆","播放","勾選","資訊","地點","首頁","檔案"]],
 es:["Icono","Ninguno","Posición del icono","Izquierda","Derecha",["Flecha","Enlace externo","Libro","Descargar","Correo","Teléfono","Carrito","Calendario","Reproducir","Marca","Información","Ubicación","Inicio","Archivo"]],
 "pt-BR":["Ícone","Nenhum","Posição do ícone","Esquerda","Direita",["Seta","Link externo","Livro","Download","E-mail","Telefone","Carrinho","Calendário","Reproduzir","Marca","Informação","Localização","Início","Arquivo"]],
 de:["Symbol","Keines","Symbolposition","Links","Rechts",["Pfeil","Externer Link","Buch","Download","E-Mail","Telefon","Warenkorb","Kalender","Wiedergabe","Häkchen","Information","Ort","Startseite","Datei"]],
 fr:["Icône","Aucune","Position de l’icône","Gauche","Droite",["Flèche","Lien externe","Livre","Télécharger","E-mail","Téléphone","Panier","Calendrier","Lecture","Coche","Information","Lieu","Accueil","Fichier"]],
 it:["Icona","Nessuna","Posizione icona","Sinistra","Destra",["Freccia","Link esterno","Libro","Download","E-mail","Telefono","Carrello","Calendario","Riproduci","Spunta","Informazione","Posizione","Home","File"]],
};
