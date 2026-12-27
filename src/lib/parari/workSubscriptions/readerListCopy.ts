// 2026-12-28 JST — PART: short labels for one subscription list.
import type {UiLocale} from "@/lib/parari/i18n/locale";
const rows:Record<UiLocale,readonly [string,string,string,string,string,string,string,string,string,string]> = {
 ja:["購読管理","購読中","販促メール許可","販促メール禁止","購読取り消し","この作者からの販促メールを許可しますか？ 同じ作者の作品すべてに適用されます。","さらに表示","購読状況を確認できません","購読終了・販促メール許可","購読情報を確認"],
 en:["Subscriptions","Subscribed","Allow promotional email","Block promotional email","Cancel subscription","Allow promotional email from this author? This applies to all their works.","Show more","Subscription unavailable","No subscription · promotional email allowed","Confirm subscription details"],
 ko:["구독 관리","구독 중","홍보 이메일 허용","홍보 이메일 차단","구독 취소","이 저자의 홍보 이메일을 허용할까요? 저자의 모든 작품에 적용됩니다.","더 보기","구독 상태 확인 불가","구독 종료 · 홍보 이메일 허용","구독 정보 확인"],
 "zh-CN":["订阅管理","订阅中","允许推广邮件","禁止推广邮件","取消订阅","允许该作者的推广邮件吗？此设置适用于其所有作品。","显示更多","无法确认订阅","订阅结束 · 允许推广邮件","确认订阅信息"],
 "zh-TW":["訂閱管理","訂閱中","允許推廣郵件","禁止推廣郵件","取消訂閱","允許該作者的推廣郵件嗎？此設定適用於其所有作品。","顯示更多","無法確認訂閱","訂閱結束 · 允許推廣郵件","確認訂閱資訊"],
 es:["Suscripciones","Suscrito","Permitir correo promocional","Bloquear correo promocional","Cancelar suscripción","¿Permitir correos promocionales de este autor? Se aplica a todas sus obras.","Mostrar más","Suscripción no disponible","Sin suscripción · correo promocional permitido","Confirmar datos de suscripción"],
 "pt-BR":["Assinaturas","Assinatura ativa","Permitir e-mails promocionais","Bloquear e-mails promocionais","Cancelar assinatura","Permitir e-mails promocionais deste autor? Aplica-se a todas as suas obras.","Mostrar mais","Assinatura indisponível","Sem assinatura · e-mail promocional permitido","Confirmar dados da assinatura"],
 de:["Abonnements","Abonniert","Werbe-E-Mails erlauben","Werbe-E-Mails sperren","Abonnement kündigen","Werbe-E-Mails dieses Autors erlauben? Gilt für alle seine Werke.","Mehr anzeigen","Abonnement nicht verfügbar","Kein Abo · Werbe-E-Mails erlaubt","Abonnementdaten bestätigen"],
 fr:["Abonnements","Abonné","Autoriser les e-mails promotionnels","Bloquer les e-mails promotionnels","Résilier l’abonnement","Autoriser les e-mails promotionnels de cet auteur ? Cela s’applique à toutes ses œuvres.","Afficher plus","Abonnement indisponible","Sans abonnement · e-mails promotionnels autorisés","Confirmer les informations d’abonnement"],
 it:["Iscrizioni","Iscrizione attiva","Consenti e-mail promozionali","Blocca e-mail promozionali","Annulla iscrizione","Consentire le e-mail promozionali di questo autore? Si applica a tutte le sue opere.","Mostra altro","Iscrizione non disponibile","Nessuna iscrizione · e-mail promozionali consentite","Conferma dati iscrizione"],
};
export function readerListCopy(locale:UiLocale){
 const [title,subscribed,allow,block,cancel,allowConfirm,more,unavailable,orphan,confirmDetails]=rows[locale]??rows.en;
 return {title,subscribed,allow,block,cancel,allowConfirm,more,unavailable,orphan,confirmDetails};
}
