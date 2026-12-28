// 2026-12-29 JST — PART: combined BUTTON authoring labels (10 UI languages).
import type {UiLocale} from "@/lib/parari/i18n/locale";
type Copy={choose:string;purchase:string;forSale:string;none:string;salesSettings:string;read:string};
export const accessButtonCopy:Record<UiLocale,Copy>={
 ja:{choose:"購読・購入",purchase:"購入する",forSale:"販売中",none:"購読・販売設定済みの対象作品がありません。",salesSettings:"販売設定",read:"作品を読む"},
 en:{choose:"Subscribe / purchase",purchase:"Buy",forSale:"For sale",none:"No subscription-enabled or on-sale works.",salesSettings:"Sales settings",read:"Read work"},
 ko:{choose:"구독 / 구매",purchase:"구매하기",forSale:"판매 중",none:"구독 또는 판매가 설정된 작품이 없습니다.",salesSettings:"판매 설정",read:"작품 읽기"},
 "zh-CN":{choose:"订阅／购买",purchase:"购买",forSale:"销售中",none:"没有已开启订阅或销售的作品。",salesSettings:"销售设置",read:"阅读作品"},
 "zh-TW":{choose:"訂閱／購買",purchase:"購買",forSale:"銷售中",none:"沒有已開啟訂閱或銷售的作品。",salesSettings:"銷售設定",read:"閱讀作品"},
 es:{choose:"Suscripción / compra",purchase:"Comprar",forSale:"En venta",none:"No hay obras con suscripción activa o en venta.",salesSettings:"Configuración de venta",read:"Leer obra"},
 "pt-BR":{choose:"Inscrição / compra",purchase:"Comprar",forSale:"À venda",none:"Não há obras com inscrição ativa ou à venda.",salesSettings:"Configuração de vendas",read:"Ler obra"},
 de:{choose:"Abonnieren / kaufen",purchase:"Kaufen",forSale:"Zum Verkauf",none:"Keine Werke mit aktivem Abo oder Verkaufsangebot.",salesSettings:"Verkaufseinstellungen",read:"Werk lesen"},
 fr:{choose:"Abonnement / achat",purchase:"Acheter",forSale:"En vente",none:"Aucune œuvre avec abonnement actif ou en vente.",salesSettings:"Paramètres de vente",read:"Lire l’œuvre"},
 it:{choose:"Iscrizione / acquisto",purchase:"Acquista",forSale:"In vendita",none:"Nessuna opera con iscrizione attiva o in vendita.",salesSettings:"Impostazioni di vendita",read:"Leggi opera"},
};
