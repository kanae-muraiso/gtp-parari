import {isUiLocale,legacyUiLanguage} from "@/lib/parari/i18n/locale";
// src/app/api/billing/checkout/route.ts
// 2026-05-16 19:15 JST

// パーツ名：Stripe Checkout API
// コメント：
// WRITERS BのStripe Checkout Sessionを作成するAPI。
// クライアント側から Authorization: Bearer <access_token> を受け取り、
// Supabaseのユーザー確認後、Stripe Checkout URLを返す。
// 戻り先URLは、PARARI既存設定の NEXT_PUBLIC_APP_URL / NEXT_PUBLIC_BASE_URL を利用する。
// NEXT_PUBLIC_SITE_URL は既存ログイン処理に影響する可能性があるため使わない。

import { NextRequest, NextResponse } from "next/server";
import { stripe } from "@/lib/billing/stripe";
import { supabaseAdmin } from "@/lib/billing/supabaseAdmin";
import {
  ensureUserBillingRow,
  saveStripeCustomerIdForUser,
  getPlanFromPriceId,
} from "@/lib/billing/supabaseBilling";
import {
  getEffectivePlan,
} from "@/lib/billing/plan";
import {
  WRITERS_B_MONTHLY_PRICE_JPY,
  getWritersBJapanPriceId,
} from "@/lib/billing/writersPricing";

import {isVideoMixerMonitor} from "@/lib/billing/productMonitor";
import { videoSalesAvailability,videoCheckoutPrice,videoPriceAmount,videoCheckoutOrigin,videoCheckoutReturn,videoCurrencyForLanguage } from "@/lib/billing/videoMixerPricing";
import {isExtensionId,extensionCheckoutReturn} from "@/lib/parari/extensions/setup";
import { lectureSalesAvailability,lectureCheckoutPrice } from "@/lib/billing/lecturePricing";
export const runtime = "nodejs";

function getBearerToken(request: NextRequest): string | null {
  const authHeader = request.headers.get("authorization");

  if (!authHeader) return null;

  const [type, token] = authHeader.split(" ");

  if (type !== "Bearer" || !token) {
    return null;
  }

  return token;
}

function getAppUrl(): string | null {
  return process.env.NEXT_PUBLIC_APP_URL ?? process.env.NEXT_PUBLIC_BASE_URL ?? null;
}

function isStripeResourceMissing(
  error: unknown,
): boolean {
  if (!error || typeof error !== "object") {
    return false;
  }

  return (
    "code" in error &&
    (error as { code?: unknown }).code ===
      "resource_missing"
  );
}

export async function POST(request: NextRequest) {
  try {
    const token = getBearerToken(request);

    if (!token) {
      return NextResponse.json(
        { error: "Unauthorized: missing access token" },
        { status: 401 }
      );
    }

    const {
      data: { user },
      error: userError,
    } = await supabaseAdmin.auth.getUser(token);

    if (userError || !user) {
      return NextResponse.json(
        { error: "Unauthorized: invalid access token" },
        { status: 401 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const requestedPlan = body?.plan ?? "plus";
    const extensionId=isExtensionId(body?.extensionId)?body.extensionId:null;
    if(body?.extensionId!==undefined&&!extensionId)return NextResponse.json({error:"INVALID_EXTENSION"},{status:400});

    // Currently the storefront sells only WRITERS B (legacy Plus).
    // Keep older Organizer/Host/Pro subscriptions intact, but do not accept
    // new Organizer purchases or upgrades through direct API calls.
    if (requestedPlan !== "plus") {
      return NextResponse.json(
        { error: "PACKAGE_NOT_AVAILABLE", message: "現在新たにお申し込みいただける有料商品はWRITERS Bのみです。" },
        { status: 400 },
      );
    }

    const lecture = body?.source === "lecture-extractor";
    const writers = body?.source === "writers";
    const video = body?.source === "video-mixer" || lecture || writers;
    const interval=body?.interval??"month";
    if(interval!=="month"&&interval!=="year"||interval==="year"&&!video)return NextResponse.json({error:"Unsupported billing interval"},{status:400});
    const currency = body?.currency;
    if(video&&(body?.language!=="ja"&&body?.language!=="en"||currency!==videoCurrencyForLanguage(body.language)))return NextResponse.json({error:"Unsupported currency for selected language"},{status:400});
    if (currency !== "jpy" && !(video && currency === "usd")) {
      return NextResponse.json({ error: "Unsupported currency" }, { status: 400 });
    }

    const sales = lecture ? lectureSalesAvailability(process.env) : videoSalesAvailability(process.env);
    const priceId = lecture ? lectureCheckoutPrice(currency,process.env,interval) : video ? videoCheckoutPrice(currency,process.env,interval) : getWritersBJapanPriceId();
    const appUrl = getAppUrl();

    if (!priceId) {
      return NextResponse.json(
        { error: "PRICE_NOT_CONFIGURED", message: "この通貨でのお申し込みは準備中です。" },
        { status: 503 },
      );
    }

    if (!appUrl) {
      return NextResponse.json(
        { error: "NEXT_PUBLIC_APP_URL or NEXT_PUBLIC_BASE_URL is not set" },
        { status: 500 }
      );
    }

    const origin = video ? videoCheckoutOrigin(appUrl,request.nextUrl.origin) : appUrl;
    if (!origin) return NextResponse.json({error:"CHECKOUT_ORIGIN_MISMATCH",message:"Checkout is not configured for this site."},{status:503});
    const planPrice = await stripe.prices.retrieve(priceId);
    const isExpectedPrice =
      planPrice.active &&
      (process.env.VERCEL_ENV !== "production" || planPrice.livemode) &&
      planPrice.currency === currency &&
      planPrice.unit_amount === (video ? videoPriceAmount(currency,interval) : WRITERS_B_MONTHLY_PRICE_JPY) &&
      (!video || planPrice.livemode === (sales.mode === "live")) &&
      planPrice.type === "recurring" &&
      planPrice.recurring?.interval === interval &&
      planPrice.recurring.interval_count === 1;

    if (!isExpectedPrice) {
      console.error(
        "[billing/checkout] Stripe price does not match plan SSOT",
        {
          plan: requestedPlan,
          priceId: planPrice.id,
          currency: planPrice.currency,
          unitAmount: planPrice.unit_amount,
          type: planPrice.type,
          interval: planPrice.recurring?.interval ?? null,
          intervalCount: planPrice.recurring?.interval_count ?? null,
        },
      );

      return NextResponse.json(
        { error: "Plan price configuration is invalid" },
        { status: 500 },
      );
    }

    const billing = await ensureUserBillingRow(user.id);
    const effectivePlan = getEffectivePlan(billing);

    if (effectivePlan !== "free") {
      return NextResponse.json(
        {
          error: "ALREADY_SUBSCRIBED",
          message:
            "すでに同等以上の有料プランをご利用中です。",
        },
        { status: 409 },
      );
    }

    if (video) {
      const {data:profile,error}=await supabaseAdmin.from("profiles").select("is_monitor").eq("user_id",user.id).maybeSingle();
      if(error)return NextResponse.json({error:"PLAN_CHECK_FAILED"},{status:503});
      if(profile?.is_monitor===true||(!lecture&&!writers&&isVideoMixerMonitor(user.app_metadata)))return NextResponse.json({error:"ALREADY_SUBSCRIBED",message:"Monitor access is already available."},{status:409});
      if(["past_due","unpaid","incomplete","paused"].includes(String(billing.billing_status)))return NextResponse.json({error:"EXISTING_BILLING",message:"Please check your existing subscription in Billing before purchasing again."},{status:409});
    }
    let stripeCustomerId = billing.stripe_customer_id;

    /*
     * Supabaseにテスト環境のCustomer IDが残っていても、
     * 本番Stripeでは利用できない。
     *
     * 現在のStripe鍵でCustomerを取得できるか確認し、
     * 存在しない場合は、この環境用のCustomerを新規作成する。
     */
    if (stripeCustomerId) {
      try {
        const existingCustomer =
          await stripe.customers.retrieve(
            stripeCustomerId,
          );

        if (
          "deleted" in existingCustomer &&
          existingCustomer.deleted
        ) {
          stripeCustomerId = null;
        }
      } catch (error) {
        if (!isStripeResourceMissing(error)) {
          throw error;
        }

        stripeCustomerId = null;
      }
    }

    if (!stripeCustomerId) {
      const customer = await stripe.customers.create({
        email: user.email ?? undefined,
        metadata: {
          supabase_user_id: user.id,
        },
      });

      stripeCustomerId = customer.id;

      await saveStripeCustomerIdForUser({
        userId: user.id,
        stripeCustomerId,
      });
    }

    {
      // DB webhook delivery can lag. Verify existing Stripe subscriptions for this
      // customer too, without treating separate CLASS subscriptions as PLUS.
      const subscriptions=await stripe.subscriptions.list({customer:stripeCustomerId,status:"all",limit:100});
      if(subscriptions.has_more||subscriptions.data.some(s=>!["canceled","incomplete_expired"].includes(s.status)&&s.items.data.some(item=>getPlanFromPriceId(item.price.id)!=="free")))
        return NextResponse.json({error:"EXISTING_BILLING",message:"An existing subscription needs review. Open Billing rather than purchasing again."},{status:409});
      const sessions=await stripe.checkout.sessions.list({customer:stripeCustomerId,status:"open",limit:100});
      if(sessions.has_more||sessions.data.some(s=>s.mode==="subscription"&&s.metadata?.plan==="plus"))
        return NextResponse.json({error:"CHECKOUT_ALREADY_OPEN",message:"A PLUS checkout is already open. Complete or cancel it before starting another."},{status:409});
    }
    const videoLanguage=body?.language==="ja"?"ja":body?.language==="en"?"en":currency==="usd"?"en":"ja";
    const baseReturn=video?videoCheckoutReturn(origin,videoLanguage):null;
    const uiLocale=isUiLocale(body?.uiLocale)&&legacyUiLanguage(body.uiLocale)===videoLanguage?body.uiLocale:videoLanguage;
    const standardReturn=baseReturn?{success:baseReturn.success.replace(/&lang=(ja|en)$/,"&lang="+uiLocale),cancel:baseReturn.cancel.replace(/&lang=(ja|en)$/,"&lang="+uiLocale)}:null;
    const videoReturn=lecture&&standardReturn?{success:standardReturn.success.replace("/video-mixer?","/lecture?"),cancel:standardReturn.cancel.replace("/video-mixer?","/lecture?")}:writers&&standardReturn?{success:standardReturn.success.replace("/video-mixer?","/packages?"),cancel:standardReturn.cancel.replace("/video-mixer?","/packages?")}:standardReturn;
    // Return only to a fixed same-origin allowlisted activation route, never a caller URL.
    const extensionReturn=extensionId&&video?extensionCheckoutReturn(origin,extensionId,uiLocale):null;
    const checkoutSession = await stripe.checkout.sessions.create({
      mode: "subscription",
      customer: stripeCustomerId,
      currency,
      locale: video ? videoLanguage : "ja",
      adaptive_pricing: { enabled: false },
      ...(video?{payment_method_types:["card" as const]}:{}),
      line_items: [
        {
          price: priceId,
          quantity: 1,
        },
      ],
      success_url: extensionReturn?.success ?? videoReturn?.success ?? `${appUrl}/billing?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: extensionReturn?.cancel ?? videoReturn?.cancel ?? `${appUrl}/billing?checkout=cancel`,
      client_reference_id: user.id,
      metadata: {
        supabase_user_id: user.id,
        plan: requestedPlan,
        ...(video?{source:lecture?"lecture-extractor":writers?"writers":"video-mixer"}:{}),
        ...(extensionId?{extension_id:extensionId}:{}),
      },
      subscription_data: {
        metadata: {
          supabase_user_id: user.id,
          plan: requestedPlan,
        },
      },
      allow_promotion_codes: false,
    },video?{idempotencyKey:"video-plus-"+user.id+"-"+currency+"-"+interval+"-"+(extensionId??"base")+"-"+Math.floor(Date.now()/300000)}:undefined);

    if (!checkoutSession.url) {
      return NextResponse.json(
        { error: "Failed to create Checkout URL" },
        { status: 500 }
      );
    }

    return NextResponse.json({
      url: checkoutSession.url,
    });
  } catch (error) {
    console.error("[billing/checkout] error", error);

    return NextResponse.json(
      { error: "Failed to create Checkout Session" },
      { status: 500 }
    );
  }
}
