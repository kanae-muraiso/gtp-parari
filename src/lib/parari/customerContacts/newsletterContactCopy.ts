// 2026-12-27 JST — PART: Newsletter contact consent UI (derived only).
import type {UiLocale} from "@/lib/parari/i18n/locale";
const rows:Record<UiLocale,readonly [string,string,string,string,string,string,string,string,string]>={
 ja:["メール共有設定","購読時のメールアドレス共有","購読者としての確認・購読に関する連絡のため、確認済みのメールアドレスをこの作者と共有します。販促メールは別の任意の同意です。","メール共有を取り消す","メール共有を取り消しても購読・閲覧権は維持されます。作者からの販促メール許諾は別に変更できます。","共有済み","共有していません","この作者への販促メール許諾はすでに有効です。未チェックでも取り消されません。","メール配信設定"],
 en:["Email sharing settings","Share email for subscription","Share your verified email with this author for subscriber identification and subscription-related communication. Promotional email requires separate optional consent.","Withdraw email sharing","Withdrawing sharing keeps your subscription and reading access. Change author promotional email permission separately.","Sharing enabled","Not sharing","Your promotional email consent for this author is already active. Leaving the box unchecked does not withdraw it.","Email preferences"],
 ko:["이메일 공유 설정","구독 이메일 공유","구독자 확인 및 구독 관련 연락을 위해 확인된 이메일을 이 저자에게 공유합니다. 홍보 이메일은 별도의 선택 동의입니다.","이메일 공유 철회","공유를 철회해도 구독과 열람 권한은 유지됩니다. 홍보 이메일 동의는 별도로 변경할 수 있습니다.","공유 중","공유하지 않음","이 저자에 대한 홍보 이메일 동의는 이미 유효합니다. 체크하지 않아도 철회되지 않습니다.","이메일 설정"],
 "zh-CN":["邮箱共享设置","订阅邮箱共享","为确认订阅者身份及联系订阅事项，向此作者共享已验证的邮箱。推广邮件需另行自愿同意。","撤回邮箱共享","撤回共享不影响订阅和阅读权限。作者的推广邮件许可可另行修改。","已共享","未共享","您已同意接收此作者的推广邮件。不勾选不会撤回现有许可。","邮件设置"],
 "zh-TW":["電子郵件共享設定","訂閱電子郵件共享","為確認訂閱者身分及聯絡訂閱事項，與此作者共享已驗證的電子郵件。推廣郵件需另行自願同意。","撤回電子郵件共享","撤回共享不影響訂閱與閱讀權限。作者的推廣郵件許可可另行修改。","已共享","未共享","您已同意接收此作者的推廣郵件。不勾選不會撤回現有許可。","郵件設定"],
 es:["Compartir correo","Compartir correo para la suscripción","Comparte tu correo verificado con este autor para identificarte y gestionar la suscripción. Los correos promocionales requieren un consentimiento opcional aparte.","Retirar el acceso al correo","Retirar el permiso no afecta la suscripción ni el acceso de lectura. El permiso promocional se cambia por separado.","Compartido","No compartido","El consentimiento promocional para este autor ya está activo. Dejar la casilla sin marcar no lo revoca.","Preferencias de correo"],
 "pt-BR":["Compartilhamento de e-mail","Compartilhar e-mail para assinatura","Compartilhe seu e-mail verificado com este autor para identificação e comunicações sobre a assinatura. E-mails promocionais exigem consentimento opcional separado.","Revogar compartilhamento","Revogar o compartilhamento não altera a assinatura nem o acesso de leitura. O consentimento promocional pode ser alterado separadamente.","Compartilhado","Não compartilhado","O consentimento promocional deste autor já está ativo. Deixar a caixa desmarcada não o revoga.","Preferências de e-mail"],
 de:["E-Mail-Freigabe","E-Mail für das Abo teilen","Teilen Sie Ihre bestätigte E-Mail mit diesem Autor zur Identifizierung und Kommunikation zum Abo. Werbe-E-Mails erfordern eine separate freiwillige Einwilligung.","E-Mail-Freigabe widerrufen","Der Widerruf ändert weder Abo noch Lesezugriff. Werbeeinwilligungen sind separat änderbar.","Freigegeben","Nicht freigegeben","Ihre Werbeeinwilligung für diesen Autor ist bereits aktiv. Ein leeres Kästchen widerruft sie nicht.","E-Mail-Einstellungen"],
 fr:["Partage de l’adresse e-mail","Partager l’e-mail pour l’abonnement","Partagez votre adresse vérifiée avec cet auteur pour votre identification et les communications liées à l’abonnement. Les e-mails promotionnels nécessitent un consentement facultatif distinct.","Retirer le partage","Retirer le partage ne change ni l’abonnement ni l’accès à la lecture. Le consentement promotionnel est modifiable séparément.","Partagé","Non partagé","Votre consentement promotionnel pour cet auteur est déjà actif. Ne pas cocher la case ne le révoque pas.","Préférences e-mail"],
 it:["Condivisione e-mail","Condividi l’e-mail per l’iscrizione","Condividi l’e-mail verificata con questo autore per identificarti e gestire le comunicazioni sull’iscrizione. Le e-mail promozionali richiedono un consenso facoltativo distinto.","Revoca condivisione","La revoca non modifica l’iscrizione né l’accesso alla lettura. Il consenso promozionale si modifica separatamente.","Condiviso","Non condiviso","Il consenso promozionale per questo autore è già attivo. Lasciare la casella vuota non lo revoca.","Preferenze e-mail"],
};
const authorHints:Record<UiLocale,string>={
 ja:"メール共有に同意し、現在も有効な購読者だけを表示します。全購読者数とは異なります。",
 en:"Only current subscribers with valid email sharing consent are shown. This is not the total subscriber count.",
 ko:"현재 구독 중이며 이메일 공유 동의가 유효한 구독자만 표시됩니다. 전체 구독자 수와 다릅니다.",
 "zh-CN":"仅显示当前有效订阅且已同意共享邮箱的读者。这不是订阅者总数。",
 "zh-TW":"僅顯示目前有效訂閱且已同意共享電子郵件的讀者。這不是訂閱者總數。",
 es:"Solo se muestran suscriptores actuales con permiso válido para compartir correo. No es el total de suscriptores.",
 "pt-BR":"São exibidos apenas assinantes atuais com consentimento válido de compartilhamento. Não é o total de assinantes.",
 de:"Nur aktuelle Abonnenten mit gültiger E-Mail-Freigabe werden angezeigt. Dies ist nicht die Gesamtzahl.",
 fr:"Seuls les abonnés actuels ayant accepté le partage de l’e-mail sont affichés. Ce n’est pas le nombre total d’abonnés.",
 it:"Sono mostrati soltanto gli iscritti attuali con consenso valido alla condivisione. Non è il totale degli iscritti.",
};
export function newsletterContactCopy(locale:UiLocale){
 const [settings,joinTitle,purpose,revoke,revokeHint,shared,notShared,marketingExisting,preferences]=rows[locale]??rows.en;
 return {settings,joinTitle,purpose,revoke,revokeHint,shared,notShared,marketingExisting,preferences,authorListHint:authorHints[locale]??authorHints.en};
}
