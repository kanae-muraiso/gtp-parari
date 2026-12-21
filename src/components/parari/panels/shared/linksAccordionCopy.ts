// 2026-12-22 JST — ten locales for the added LINKS and ACCORDION controls.
import type { UiLocale } from "@/lib/parari/i18n/locale";
type Copy=[format:string,buttons:string,vertical:string,text:string,add:string,label:string,edit:string,remove:string,earlier:string,later:string,initial:string,closed:string,opened:string,headerColor:string,bodyColor:string,title:string,body:string,resetFrame:string,allLinks:string];
export const linksAccordionCopy:Record<UiLocale,Copy>={
 ja:["表示形式","ボタン","縦並び","テキスト","リンクを追加","リンク名","リンクを編集","削除","前へ移動","後へ移動","初期状態","閉じる","開く","見出し色","本文色","タイトル","本文を入力","枠の設定を初期化","全リンクの開き方"],
 en:["Layout","Buttons","Vertical","Text","Add link","Link label","Edit link","Remove","Move earlier","Move later","Initial state","Closed","Open","Header color","Body color","Title","Enter text","Reset frame","Open all links in"],
 ko:["표시 형식","버튼","세로","텍스트","링크 추가","링크 이름","링크 편집","삭제","앞으로 이동","뒤로 이동","초기 상태","닫힘","열림","제목 색","본문 색","제목","본문 입력","테두리 설정 초기화","모든 링크 열기"],
 "zh-CN":["显示形式","按钮","纵向","文本","添加链接","链接名称","编辑链接","删除","向前移动","向后移动","初始状态","折叠","展开","标题颜色","正文颜色","标题","输入正文","重置边框设置","所有链接的打开方式"],
 "zh-TW":["顯示形式","按鈕","直向","文字","新增連結","連結名稱","編輯連結","刪除","向前移動","向後移動","初始狀態","收合","展開","標題顏色","正文顏色","標題","輸入正文","重設外框設定","所有連結的開啟方式"],
 es:["Formato","Botones","Vertical","Texto","Añadir enlace","Nombre del enlace","Editar enlace","Eliminar","Mover antes","Mover después","Estado inicial","Cerrado","Abierto","Color del título","Color del cuerpo","Título","Escribe el texto","Restablecer marco","Abrir todos los enlaces en"],
 "pt-BR":["Formato","Botões","Vertical","Texto","Adicionar link","Nome do link","Editar link","Excluir","Mover antes","Mover depois","Estado inicial","Fechado","Aberto","Cor do título","Cor do corpo","Título","Digite o texto","Redefinir moldura","Abrir todos os links em"],
 de:["Anzeigeform","Schaltflächen","Vertikal","Text","Link hinzufügen","Linkname","Link bearbeiten","Entfernen","Nach vorn","Nach hinten","Anfangszustand","Geschlossen","Offen","Titelfarbe","Textbereichsfarbe","Titel","Text eingeben","Rahmen zurücksetzen","Alle Links öffnen in"],
 fr:["Format","Boutons","Vertical","Texte","Ajouter un lien","Nom du lien","Modifier le lien","Supprimer","Déplacer avant","Déplacer après","État initial","Fermé","Ouvert","Couleur du titre","Couleur du corps","Titre","Saisir le texte","Réinitialiser le cadre","Ouvrir tous les liens dans"],
 it:["Formato","Pulsanti","Verticale","Testo","Aggiungi link","Nome del link","Modifica link","Elimina","Sposta prima","Sposta dopo","Stato iniziale","Chiuso","Aperto","Colore titolo","Colore corpo","Titolo","Inserisci testo","Ripristina cornice","Apri tutti i link in"],
};
export const LEGACY_UI_VARIANTS=["","primary","secondary","success","danger","warning","info","light","dark"] as const;
