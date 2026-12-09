import type {UiLocale} from "../i18n/locale";
// Shared landing-page copy and catalog description. Authoring preference is free.
export const MULTILINGUAL_MANUAL="https://www.parari.app/p/3e41f84f-ac18-427c-809b-ec44c900f399";
export const multilingualCopy:Record<UiLocale,readonly [string,string,string,string,string,string,string,string]>={
 ja:["一つの作品を、最大10言語で出版。","無料EXTENSION","AIで9言語を一括翻訳","原文と訳文を見比べて修正","翻訳版をまとめて公開","作者が初期表示言語を指定","多言語出版マニュアル","対応する単独PAGEが対象です。翻訳にはお好きな外部AIを利用できます。"],
 en:["Publish one work in up to 10 languages.","Free extension","Translate into nine languages with AI in one batch","Edit translations alongside the original","Publish translations together","Choose the opening language","Multilingual publishing manual","For supported standalone PAGEs. Use the external AI service of your choice."],
 ko:["하나의 작품을 최대 10개 언어로 출판하세요.","무료 확장 기능","AI로 9개 언어 일괄 번역","원문과 번역문을 비교하며 수정","번역 일괄 공개","첫 표시 언어 선택","다국어 출판 매뉴얼","지원되는 단독 PAGE 대상입니다. 원하는 외부 AI를 사용할 수 있습니다."],
 "zh-CN":["一份作品，最多以十种语言出版。","免费扩展","使用 AI 一次翻译九种语言","对照原文修改译文","批量发布译文","作者指定初始显示语言","多语言出版手册","适用于受支持的独立 PAGE。可使用您选择的外部 AI。"],
 "zh-TW":["一份作品，最多以十種語言出版。","免費擴充功能","使用 AI 一次翻譯九種語言","對照原文修改譯文","批次發布譯文","作者指定初始顯示語言","多語言出版手冊","適用於受支援的獨立 PAGE。可使用您選擇的外部 AI。"],
 es:["Publica una obra en hasta 10 idiomas.","Extensión gratuita","Traduce a nueve idiomas con IA de una vez","Edita las traducciones junto al original","Publica las traducciones en conjunto","Elige el idioma inicial","Manual de publicación multilingüe","Para PAGE independientes compatibles. Utiliza la IA externa que prefieras."],
 "pt-BR":["Publique uma obra em até 10 idiomas.","Extensão gratuita","Traduza para nove idiomas com IA de uma só vez","Edite as traduções ao lado do original","Publique as traduções em conjunto","Escolha o idioma inicial","Manual de publicação multilíngue","Para PAGE independentes compatíveis. Use a IA externa de sua preferência."],
 de:["Veröffentliche ein Werk in bis zu 10 Sprachen.","Kostenlose Erweiterung","Mit KI in neun Sprachen gleichzeitig übersetzen","Übersetzungen neben dem Original bearbeiten","Übersetzungen gemeinsam veröffentlichen","Anzeigesprache beim Öffnen wählen","Handbuch für mehrsprachiges Publizieren","Für unterstützte eigenständige PAGEs. Nutze einen externen KI-Dienst deiner Wahl."],
 fr:["Publiez une œuvre dans un maximum de 10 langues.","Extension gratuite","Traduisez en neuf langues avec l’IA en une fois","Modifiez les traductions à côté de l’original","Publiez les traductions ensemble","Choisissez la langue d’ouverture","Manuel de publication multilingue","Pour les PAGE autonomes compatibles. Utilisez l’IA externe de votre choix."],
 it:["Pubblica un’opera in un massimo di 10 lingue.","Estensione gratuita","Traduci in nove lingue con l’IA in una volta sola","Modifica le traduzioni accanto all’originale","Pubblica insieme le traduzioni","Scegli la lingua di apertura","Manuale di pubblicazione multilingue","Per PAGE autonome compatibili. Usa il servizio di IA esterno che preferisci."]
};
export function multilingualManualHref(locale:UiLocale){return MULTILINGUAL_MANUAL+"?contentLang="+encodeURIComponent(locale);}
