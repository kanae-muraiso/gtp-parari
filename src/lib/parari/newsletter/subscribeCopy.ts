import type {UiLocale} from "@/lib/parari/i18n/locale";
// subscribe, subscribed, unsubscribe, description, shelf, empty, choose, unavailable, failure, login, limit
const copy:Record<UiLocale,readonly string[]>={
 ja:["無料で購読する","購読中","購読を解除","最新号をあなたの書棚にお届けします。","購読中","購読中のニュースレターはありません。","購読対象のBOOK","購読登録を受け付けていません。","処理できませんでした。再試行してください。","ログインして購読する","購読者数の上限に達しました。"],
 en:["Subscribe for free","Subscribed","Unsubscribe","Get the latest issues on your bookshelf.","Subscriptions","No active newsletter subscriptions.","Newsletter BOOK","Subscriptions are not available.","Something went wrong. Try again.","Sign in to subscribe","Subscriber limit reached."],
 ko:["무료 구독","구독 중","구독 취소","최신 호를 내 책장에서 만나세요.","구독 중","구독 중인 뉴스레터가 없습니다.","뉴스레터 BOOK","구독할 수 없습니다.","오류가 발생했습니다. 다시 시도하세요.","로그인하여 구독","구독자 한도에 도달했습니다."],
 "zh-CN":["免费订阅","已订阅","取消订阅","在书架接收最新一期。","订阅","暂无订阅的新闻通讯。","订阅 BOOK","暂不接受订阅。","操作失败，请重试。","登录后订阅","订阅人数已达上限。"],
 "zh-TW":["免費訂閱","已訂閱","取消訂閱","在書架接收最新一期。","訂閱","目前沒有訂閱的電子報。","訂閱 BOOK","暫不接受訂閱。","操作失敗，請重試。","登入後訂閱","訂閱人數已達上限。"],
 es:["Suscribirse gratis","Suscrito","Cancelar suscripción","Recibe las últimas ediciones en tu biblioteca.","Suscripciones","No hay suscripciones activas.","BOOK del boletín","Las suscripciones no están disponibles.","No se pudo completar. Inténtalo de nuevo.","Inicia sesión para suscribirte","Se alcanzó el límite de suscriptores."],
 "pt-BR":["Assinar gratuitamente","Assinado","Cancelar assinatura","Receba as últimas edições na sua estante.","Assinaturas","Nenhuma assinatura ativa.","BOOK da newsletter","Assinaturas indisponíveis.","Não foi possível concluir. Tente novamente.","Entre para assinar","Limite de assinantes atingido."],
 de:["Kostenlos abonnieren","Abonniert","Abo beenden","Erhalte die neuesten Ausgaben im Bücherregal.","Abonnements","Keine aktiven Newsletter-Abos.","Newsletter-BOOK","Abonnements nicht verfügbar.","Vorgang fehlgeschlagen. Erneut versuchen.","Anmelden und abonnieren","Abonnentenlimit erreicht."],
 fr:["S’abonner gratuitement","Abonné","Se désabonner","Recevez les derniers numéros dans votre bibliothèque.","Abonnements","Aucun abonnement actif.","BOOK de la lettre","Abonnements indisponibles.","Échec. Réessayez.","Connectez-vous pour vous abonner","Limite d’abonnés atteinte."],
 it:["Iscriviti gratuitamente","Iscritto","Annulla iscrizione","Ricevi gli ultimi numeri nella tua libreria.","Iscrizioni","Nessuna iscrizione attiva.","BOOK della newsletter","Iscrizioni non disponibili.","Operazione non riuscita. Riprova.","Accedi per iscriverti","Limite di iscritti raggiunto."],
};
const settings:Record<UiLocale,readonly string[]>={
 ja:["このBOOK","ボタンの文言","案内文"],
 en:["This BOOK","Button label","Description"],
 ko:["이 BOOK","버튼 문구","안내문"],
 "zh-CN":["本 BOOK","按钮文字","说明"],
 "zh-TW":["此 BOOK","按鈕文字","說明"],
 es:["Este BOOK","Texto del botón","Descripción"],
 "pt-BR":["Este BOOK","Texto do botão","Descrição"],
 de:["Dieses BOOK","Schaltflächentext","Beschreibung"],
 fr:["Ce BOOK","Texte du bouton","Description"],
 it:["Questo BOOK","Testo del pulsante","Descrizione"],
};
export function subscribeCopy(locale:UiLocale){const [thisBook,buttonLabel,descriptionLabel]=settings[locale]??settings.en;const [subscribe,subscribed,unsubscribe,description,shelf,empty,choose,unavailable,failure,login,limit]=copy[locale]??copy.en;return {subscribe,subscribed,unsubscribe,description,shelf,empty,choose,unavailable,failure,login,limit,thisBook,buttonLabel,descriptionLabel};}
