// src/app/api/square/webhook/route.ts
// 2026-10-05 00:25 JST
// PART: Square webhook router
// コメント:
// - APPLICATION単発決済
// - 作品等の単発販売
// - Square Subscriptionの月謝支払い
// を同じ署名検証・重複排除の下で処理する。

import {
  createHmac,
  timingSafeEqual,
} from "crypto";
import {
  NextRequest,
  NextResponse,
} from "next/server";

import { getUserPlanAccess } from "@/lib/billing/access";
import { supabaseAdmin } from "@/lib/billing/supabaseAdmin";
import {
  refundSquarePayment,
  retrieveSquareCustomer,
  retrieveSquareSubscription,
  retrieveSquareSubscriptionInvoice,
} from "@/lib/square/api";
import {
  getSquareWebhookNotificationUrl,
  getSquareWebhookSignatureKey,
} from "@/lib/square/config";
import {
  getUsableSquareConnection,
} from "@/lib/square/connection";

import {fullyPaidNewsletterInvoice,newsletterPaidExpiry} from "@/lib/parari/newsletter/squarePaymentProof";

export const runtime = "nodejs";

type SquarePayment = {
  id?: string;
  order_id?: string;
  status?: string;
  amount_money?: {
    amount?: number;
    currency?: string;
  };
};

type SquareInvoice = {
  id?: string;
  order_id?: string;
  subscription_id?: string;
  primary_recipient?: {
    customer_id?: string;
  };
};

type SquareRefund = {
  id?: string;
  payment_id?: string;
  order_id?: string;
  status?: string;
  amount_money?: {
    amount?: number;
    currency?: string;
  };
};

type SquareSubscription = {
  id?: string;
  customer_id?: string;
  plan_variation_id?: string;
  status?: string;
};

type SquareWebhookEvent = {
  event_id?: string;
  type?: string;
  merchant_id?: string;
  created_at?: string;
  data?: {
    object?: {
      payment?: SquarePayment;
      invoice?: SquareInvoice;
      refund?: SquareRefund;
      subscription?: SquareSubscription;
    };
  };
};

function validSignature(
  rawBody: string,
  signature: string,
): boolean {
  const expected = createHmac(
    "sha256",
    getSquareWebhookSignatureKey(),
  )
    .update(
      getSquareWebhookNotificationUrl() +
        rawBody,
      "utf8",
    )
    .digest("base64");

  const a = Buffer.from(signature);
  const b = Buffer.from(expected);

  return (
    a.length === b.length &&
    timingSafeEqual(a, b)
  );
}

async function markProcessed(
  eventId: string,
): Promise<void> {
  await supabaseAdmin
    .from("square_webhook_events")
    .update({
      processed_at:
        new Date().toISOString(),
    })
    .eq("event_id", eventId);
}

function toMajorUnits(
  amountMinor: number,
  currency: string,
): number {
  return new Set(["JPY", "KRW", "VND"]).has(
    currency,
  )
    ? amountMinor
    : amountMinor / 100;
}

function toMinorUnits(
  amount: number,
  currency: string,
): number {
  return Math.round(
    amount *
      (
        new Set(["JPY", "KRW", "VND"]).has(
          currency,
        )
          ? 1
          : 100
      ),
  );
}

function billingMonth(
  value: string | undefined,
): string {
  const date = value
    ? new Date(value)
    : new Date();

  const safe =
    Number.isNaN(date.getTime())
      ? new Date()
      : date;

  return new Date(
    Date.UTC(
      safe.getUTCFullYear(),
      safe.getUTCMonth(),
      1,
    ),
  )
    .toISOString()
    .slice(0, 10);
}

async function handleApplicationPayment(
  input: {
    eventId: string;
    merchantId?: string;
    payment: Required<
      Pick<
        SquarePayment,
        "id" | "order_id" | "amount_money"
      >
    >;
  },
): Promise<boolean> {
  const { payment } = input;

  const {
    data: paymentRecord,
    error: paymentRecordError,
  } = await supabaseAdmin
    .from("application_payments")
    .select(
      "id,owner_user_id,merchant_id,amount,currency,status",
    )
    .eq(
      "provider_order_id",
      payment.order_id,
    )
    .maybeSingle();

  if (paymentRecordError) {
    throw paymentRecordError;
  }

  if (!paymentRecord) {
    return false;
  }

  if (
    input.merchantId &&
    paymentRecord.merchant_id !==
      input.merchantId
  ) {
    throw new Error(
      "Square merchant mismatch",
    );
  }

  const amountMinor =
    payment.amount_money.amount!;
  const currency =
    payment.amount_money.currency!
      .toUpperCase();
  const amount =
    toMajorUnits(
      amountMinor,
      currency,
    );

  const payload={p_order_id:payment.order_id,p_payment_id:payment.id,p_amount:amount,p_currency:currency};
  // CLASS-only transactional wrapper; existing APPLICATION payments retain
  // their original path. This switch remains off until the SQL is deployed.
  const classCompletion=process.env.CLASS_B_SQUARE_EVENT_READY==="true"
    ? await supabaseAdmin.rpc("class_b_square_event_complete",{...payload,p_merchant:input.merchantId??null})
    : null;
  if(classCompletion?.error)throw classCompletion.error;
  const classHandled=Array.isArray(classCompletion?.data)&&classCompletion.data.length>0;
  const {data:completionRows,error:completionError}=classHandled
    ? classCompletion!
    : await supabaseAdmin.rpc("complete_application_square_payment",payload);

  if (completionError) {
    throw completionError;
  }

  const completion =
    Array.isArray(completionRows)
      ? completionRows[0]
      : completionRows;

  if (
    completion?.was_expired === true
  ) {
    const connection =
      await getUsableSquareConnection(
        paymentRecord.owner_user_id,
      );

    await refundSquarePayment({
      accessToken:
        connection.accessToken,
      paymentId: payment.id,
      amountMinor,
      currency,
      idempotencyKey: classHandled ? `late-${paymentRecord.id}` : `late-${input.eventId}`.slice(0,45),
      reason:
        "PARARI APPLICATION payment hold expired",
    });

    // Square may return PENDING. For CLASS the signed completed refund
    // webhook, not the refund request itself, is the final authority.
    if(classHandled)return true;

    const { error: refundUpdateError } =
      await supabaseAdmin
        .from("application_payments")
        .update({
          status: "refunded",
          refunded_at:
            new Date().toISOString(),
          updated_at:
            new Date().toISOString(),
        })
        .eq("id", paymentRecord.id);

    if (refundUpdateError) {
      throw refundUpdateError;
    }
  }

  return true;
}

async function handleCommercePayment(
  input: {
    merchantId?: string;
    payment: Required<
      Pick<
        SquarePayment,
        "id" | "order_id" | "amount_money"
      >
    >;
  },
): Promise<boolean> {
  const { payment } = input;

  const {
    data: purchase,
    error: purchaseError,
  } = await supabaseAdmin
    .from("commerce_purchases")
    .select(
      "id,owner_user_id,merchant_id,amount,currency",
    )
    .eq(
      "provider_order_id",
      payment.order_id,
    )
    .maybeSingle();

  if (purchaseError) {
    throw purchaseError;
  }

  if (!purchase) {
    return false;
  }

  if (
    input.merchantId &&
    purchase.merchant_id !==
      input.merchantId
  ) {
    throw new Error(
      "Square commerce merchant mismatch",
    );
  }

  const currency =
    payment.amount_money.currency!
      .toUpperCase();
  const amount =
    toMajorUnits(
      payment.amount_money.amount!,
      currency,
    );

  const { error } =
    await supabaseAdmin.rpc(
      "complete_commerce_square_payment",
      {
        p_order_id:
          payment.order_id,
        p_payment_id:
          payment.id,
        p_amount:
          amount,
        p_currency:
          currency,
      },
    );

  if (error) {
    throw error;
  }

  return true;
}

async function handleClassEventRefund(event:SquareWebhookEvent):Promise<boolean>{
  if(process.env.CLASS_B_SQUARE_EVENT_READY!=="true")return false;
  const refund=event.data?.object?.refund;
  if(!refund?.id||!refund.payment_id||refund.status?.toUpperCase()!=="COMPLETED"||
    !Number.isSafeInteger(refund.amount_money?.amount)||!refund.amount_money?.amount||!refund.amount_money.currency)return false;
  const currency=refund.amount_money.currency.toUpperCase();
  const {data,error}=await supabaseAdmin.rpc("class_b_square_event_refund",{
    p_refund_id:refund.id,p_payment_id:refund.payment_id,p_order_id:refund.order_id??null,
    p_merchant:event.merchant_id??null,p_amount:toMajorUnits(refund.amount_money.amount,currency),p_currency:currency
  });
  if(error)throw error;
  return data===true;
}

async function handleCommerceRefund(
  event: SquareWebhookEvent,
): Promise<boolean> {
  const refund =
    event.data?.object?.refund;

  if (
    !refund?.id ||
    !refund.payment_id ||
    String(refund.status ?? "").toUpperCase() !==
      "COMPLETED" ||
    !refund.amount_money?.amount ||
    !refund.amount_money.currency
  ) {
    return false;
  }

  const {
    data: purchase,
    error: purchaseError,
  } = await supabaseAdmin
    .from("commerce_purchases")
    .select(
      "id,product_id,owner_user_id,buyer_user_id,amount,currency,status,refunded_amount",
    )
    .eq(
      "provider_payment_id",
      refund.payment_id,
    )
    .maybeSingle();

  if (purchaseError) {
    throw purchaseError;
  }

  if (!purchase) {
    return false;
  }

  const currency =
    String(
      refund.amount_money.currency,
    ).toUpperCase();
  const refundedAmount =
    toMajorUnits(
      refund.amount_money.amount,
      currency,
    );

  if (
    currency !==
    String(purchase.currency)
      .toUpperCase()
  ) {
    return true;
  }

  const now =
    new Date().toISOString();

  const {
    error: refundLedgerError,
  } = await supabaseAdmin
    .from("commerce_refunds")
    .insert({
      purchase_id:
        purchase.id,
      owner_user_id:
        purchase.owner_user_id,
      buyer_user_id:
        purchase.buyer_user_id,
      provider_refund_id:
        refund.id,
      amount:
        refundedAmount,
      currency,
      status: "completed",
      completed_at: now,
    });

  if (refundLedgerError) {
    if (
      refundLedgerError.code ===
      "23505"
    ) {
      return true;
    }

    throw refundLedgerError;
  }

  const currentRefunded =
    Number(
      purchase.refunded_amount ?? 0,
    );
  const nextRefunded =
    currentRefunded +
    refundedAmount;
  const isFullRefund =
    nextRefunded >=
    Number(purchase.amount);

  const { error: purchaseUpdateError } =
    await supabaseAdmin
      .from("commerce_purchases")
      .update({
        refunded_amount:
          nextRefunded,
        status:
          isFullRefund
            ? "refunded"
            : purchase.status,
        refunded_at:
          isFullRefund
            ? now
            : null,
        updated_at: now,
      })
      .eq("id", purchase.id);

  if (purchaseUpdateError) {
    throw purchaseUpdateError;
  }

  if (isFullRefund) {
    const {
      error: entitlementError,
    } = await supabaseAdmin
      .from("commerce_entitlements")
      .update({
        status: "revoked",
        updated_at: now,
      })
      .eq(
        "source_purchase_id",
        purchase.id,
      )
      .eq(
        "user_id",
        purchase.buyer_user_id,
      );

    if (entitlementError) {
      throw entitlementError;
    }
  }

  return true;
}

async function handleRecurringChargeFailure(
  event: SquareWebhookEvent,
): Promise<boolean> {
  const invoice =
    event.data?.object?.invoice;

  if (!invoice?.subscription_id) {
    return false;
  }

  const { data, error } =
    await supabaseAdmin
      .from("commerce_subscriptions")
      .update({
        status:
          "PAYMENT_FAILED",
        updated_at:
          new Date().toISOString(),
      })
      .eq(
        "provider_subscription_id",
        invoice.subscription_id,
      )
      .select("id")
      .maybeSingle();

  if (error) {
    throw error;
  }

  return Boolean(data);
}

async function getSquareOwnerUserId(
  merchantId: string | undefined,
): Promise<string | null> {
  if (!merchantId) return null;

  const { data, error } =
    await supabaseAdmin
      .from("square_connections")
      .select("owner_user_id")
      .eq("merchant_id", merchantId)
      .maybeSingle();

  if (error) {
    throw error;
  }

  return data?.owner_user_id ?? null;
}

async function ensureCommerceSubscription(
  event: SquareWebhookEvent,
  squareSubscription: {
    id: string;
    customerId: string;
    planVariationId: string;
    status: string | null;
  },
  checkoutOrderId?: string | null,
) {
  const {
    data: existing,
    error: existingError,
  } = await supabaseAdmin
    .from("commerce_subscriptions")
    .select("*")
    .eq(
      "provider_subscription_id",
      squareSubscription.id,
    )
    .maybeSingle();

  if (existingError) {
    throw existingError;
  }

  if (existing) {
    return existing;
  }

  type CheckoutRow = {
    id: string;
    product_id: string;
    owner_user_id: string;
    buyer_user_id: string;
    buyer_email: string | null;
    billing_amount: number | string;
    billing_currency: string;
    square_plan_variation_id: string;
    status: string;
    created_at: string;
  };

  let checkout:
    | CheckoutRow
    | null = null;

  if (checkoutOrderId) {
    const {
      data: exactCheckout,
      error: exactCheckoutError,
    } = await supabaseAdmin
      .from(
        "commerce_subscription_checkouts",
      )
      .select(
        "id,product_id,owner_user_id,buyer_user_id,buyer_email,billing_amount,billing_currency,square_plan_variation_id,status,created_at",
      )
      .eq(
        "provider_order_id",
        checkoutOrderId,
      )
      .maybeSingle();

    if (exactCheckoutError) {
      throw exactCheckoutError;
    }

    checkout =
      exactCheckout as
        | CheckoutRow
        | null;
  }

  if (!checkout) {
    const {
      data: product,
      error: productError,
    } = await supabaseAdmin
      .from("commerce_products")
      .select(
        "id,owner_user_id,work_id,product_type,billing_interval",
      )
      .eq(
        "square_plan_variation_id",
        squareSubscription.planVariationId,
      )
      .maybeSingle();

    if (productError) {
      throw productError;
    }

    if (!product) {
      return null;
    }

    const connection =
      await getUsableSquareConnection(
        product.owner_user_id,
      );

    if (
      event.merchant_id &&
      connection.merchantId !==
        event.merchant_id
    ) {
      throw new Error(
        "Square recurring merchant mismatch",
      );
    }

    const customer =
      await retrieveSquareCustomer({
        accessToken:
          connection.accessToken,
        customerId:
          squareSubscription.customerId,
      });

    const customerEmail =
      customer.emailAddress;

    if (!customerEmail) {
      console.warn(
        "[square/webhook] recurring customer has no email",
        squareSubscription.id,
      );

      return null;
    }

    const {
      data: checkouts,
      error: checkoutError,
    } = await supabaseAdmin
      .from(
        "commerce_subscription_checkouts",
      )
      .select(
        "id,product_id,owner_user_id,buyer_user_id,buyer_email,billing_amount,billing_currency,square_plan_variation_id,status,created_at",
      )
      .eq(
        "product_id",
        product.id,
      )
      .eq(
        "square_plan_variation_id",
        squareSubscription.planVariationId,
      )
      .eq("status", "pending")
      .eq(
        "buyer_email",
        customerEmail,
      )
      .order(
        "created_at",
        { ascending: false },
      )
      .limit(product.work_id&&product.product_type==="recurring"&&product.billing_interval==="monthly"?2:1);

    if (checkoutError) {
      throw checkoutError;
    }

    if(product.work_id&&product.product_type==="recurring"&&product.billing_interval==="monthly"&&(checkouts?.length??0)>1)throw new Error("Ambiguous newsletter checkout");
    checkout =
      ((checkouts?.[0] ??
        null) as
        | CheckoutRow
        | null);
  }

  if (!checkout) {
    console.warn(
      "[square/webhook] no matching recurring checkout",
      {
        subscriptionId:
          squareSubscription.id,
        checkoutOrderId:
          checkoutOrderId ??
          null,
      },
    );

    return null;
  }

  if (
    checkout.square_plan_variation_id !==
    squareSubscription.planVariationId
  ) {
    throw new Error(
      "Square recurring plan variation mismatch",
    );
  }

  const {data:checkoutProduct,error:checkoutProductError}=await supabaseAdmin.from("commerce_products").select("work_id,product_type,billing_interval").eq("id",checkout.product_id).maybeSingle();
  if(checkoutProductError)throw checkoutProductError;
  if(checkoutProduct?.work_id&&checkoutProduct.product_type==="recurring"&&checkoutProduct.billing_interval==="monthly"&&checkout.status!=="pending")throw new Error("Newsletter checkout already bound");
  const connection =
    await getUsableSquareConnection(
      checkout.owner_user_id,
    );

  if (
    event.merchant_id &&
    connection.merchantId !==
      event.merchant_id
  ) {
    throw new Error(
      "Square recurring merchant mismatch",
    );
  }

  const billingAmount =
    Number(
      checkout.billing_amount,
    );
  const billingCurrency =
    String(
      checkout.billing_currency,
    )
      .trim()
      .toUpperCase();

  if (
    !Number.isFinite(
      billingAmount,
    ) ||
    billingAmount <= 0 ||
    !billingCurrency
  ) {
    throw new Error(
      "Recurring checkout billing snapshot is invalid",
    );
  }

  const { entitlements } =
    await getUserPlanAccess(
      checkout.owner_user_id,
    );

  const {
    data: inserted,
    error: insertError,
  } = await supabaseAdmin
    .from("commerce_subscriptions")
    .insert({
      product_id:
        checkout.product_id,
      owner_user_id:
        checkout.owner_user_id,
      buyer_user_id:
        checkout.buyer_user_id,
      buyer_email:
        checkout.buyer_email,
      provider: "square",
      provider_customer_id:
        squareSubscription.customerId,
      provider_subscription_id:
        squareSubscription.id,
      billing_amount:
        billingAmount,
      billing_currency:
        billingCurrency,
      status:
        String(
          squareSubscription.status ??
            "ACTIVE",
        ).toUpperCase(),
      app_fee_bps:
        entitlements.salesFeeBps,
    })
    .select("*")
    .single();

  if (
    insertError ||
    !inserted
  ) {
    throw insertError ??
      new Error(
        "Failed to create commerce subscription",
      );
  }

  const {
    error: checkoutUpdateError,
  } = await supabaseAdmin
    .from(
      "commerce_subscription_checkouts",
    )
    .update({
      status: "active",
      updated_at:
        new Date().toISOString(),
    })
    .eq(
      "id",
      checkout.id,
    );

  if (checkoutUpdateError) {
    throw checkoutUpdateError;
  }

  return inserted;
}

async function handleInvoicePaymentMade(
  event: SquareWebhookEvent,
): Promise<boolean> {
  const invoice =
    event.data?.object?.invoice;

  if (
    !invoice?.id ||
    !invoice.subscription_id
  ) {
    return false;
  }

  let {
    data: subscription,
    error: subscriptionError,
  } = await supabaseAdmin
    .from("commerce_subscriptions")
    .select("*")
    .eq(
      "provider_subscription_id",
      invoice.subscription_id,
    )
    .maybeSingle();

  if (subscriptionError) {
    throw subscriptionError;
  }

  if (!subscription) {
    const ownerUserId =
      await getSquareOwnerUserId(
        event.merchant_id,
      );

    if (!ownerUserId) {
      return false;
    }

    const connection =
      await getUsableSquareConnection(
        ownerUserId,
      );
    const remote =
      await retrieveSquareSubscription({
        accessToken:
          connection.accessToken,
        subscriptionId:
          invoice.subscription_id,
      });

    subscription =
      await ensureCommerceSubscription(
        event,
        remote,
        invoice.order_id ?? null,
      );

    if (!subscription) {
      return false;
    }
  }

  const amount =
    Number(
      subscription.billing_amount,
    );
  const currency =
    String(
      subscription.billing_currency,
    ).toUpperCase();

  if (
    !Number.isFinite(amount) ||
    amount <= 0 ||
    !currency
  ) {
    throw new Error(
      "Recurring subscription billing snapshot is invalid",
    );
  }
  const amountMinor =
    toMinorUnits(amount, currency);
  const {data:product,error:productError}=await supabaseAdmin.from("commerce_products")
    .select("work_id,product_type,billing_interval,owner_user_id").eq("id",subscription.product_id).maybeSingle();
  if(productError)throw productError;
  const newsletterProduct=product?.product_type==="recurring"&&product.billing_interval==="monthly"&&!!product.work_id;
  let paidProof:{expiry:string;versionAt:string}|null=null;
  if(newsletterProduct&&product){
    const connection=await getUsableSquareConnection(subscription.owner_user_id);
    if(!event.merchant_id||connection.merchantId!==event.merchant_id||product.owner_user_id!==subscription.owner_user_id)throw new Error("Newsletter merchant mismatch");
    const remote=await retrieveSquareSubscription({accessToken:connection.accessToken,subscriptionId:invoice.subscription_id});
    const proof=await retrieveSquareSubscriptionInvoice({accessToken:connection.accessToken,invoiceId:invoice.id});
    if(remote.id!==invoice.subscription_id||remote.customerId!==subscription.provider_customer_id||proof.subscription_id!==remote.id||proof.primary_recipient?.customer_id!==remote.customerId)throw new Error("Newsletter subscription mismatch");
    if(proof.status!=="PAID")return true; // partial or refunded is never a grant
    if(!fullyPaidNewsletterInvoice(proof,remote.id,remote.customerId,amountMinor,currency))throw new Error("Newsletter invoice amount mismatch");
    if(!remote.invoiceIds.includes(invoice.id))throw new Error("Square has not reconciled the invoice yet");
    if(remote.invoiceIds[0]===invoice.id){
      const expiry=newsletterPaidExpiry(remote.chargedThroughDate,remote.timezone);
      if(!expiry)throw new Error("Could not confirm paid billing period");
      if(Date.parse(expiry)>Date.now())paidProof={expiry,versionAt:proof.updated_at!};
    }
  }
  const feeMinor =
    Math.min(
      amountMinor,
      Math.floor(
        (
          amountMinor *
          Number(
            subscription.app_fee_bps ??
              500,
          )
        ) /
          10000,
      ),
    );
  const feeAmount =
    toMajorUnits(
      feeMinor,
      currency,
    );

  const { error: ledgerError } =
    await supabaseAdmin
      .from(
        "commerce_platform_fee_ledger",
      )
      .insert({
        owner_user_id:
          subscription.owner_user_id,
        subscription_id:
          subscription.id,
        provider_charge_id:
          invoice.id,
        gross_amount: amount,
        fee_amount: feeAmount,
        currency,
        paid_at:
          event.created_at ??
          new Date().toISOString(),
        billing_month:
          billingMonth(
            event.created_at,
          ),
        status: "open",
      });

  if (
    ledgerError &&
    ledgerError.code !== "23505"
  ) {
    throw ledgerError;
  }

  const { error: subscriptionUpdateError } =
    await supabaseAdmin
      .from("commerce_subscriptions")
      .update({
        status: newsletterProduct&&!paidProof?subscription.status:"ACTIVE",
        provider_customer_id:
          invoice.primary_recipient
            ?.customer_id ??
          subscription.provider_customer_id ??
          null,
        last_payment_at:
          newsletterProduct&&subscription.last_payment_at&&Date.parse(subscription.last_payment_at)>Date.parse(event.created_at??"")?subscription.last_payment_at:
          event.created_at ??
          new Date().toISOString(),
        updated_at:
          new Date().toISOString(),
      })
      .eq("id", subscription.id);

  if (subscriptionUpdateError) {
    throw subscriptionUpdateError;
  }
  if(paidProof){
    const {error}=await supabaseAdmin.rpc("parari_apply_newsletter_payment",{
      p_subscription:invoice.subscription_id,p_expiry:paidProof.expiry,p_version_at:paidProof.versionAt,p_paid:true,
    });
    if(error)throw error;
  }

  return true;
}

async function handleNewsletterInvoiceRefund(event:SquareWebhookEvent):Promise<boolean>{
  const invoice=event.data?.object?.invoice;
  if(!invoice?.id||!invoice.subscription_id)return false;
  const {data:subscription,error}=await supabaseAdmin.from("commerce_subscriptions").select("id,product_id,owner_user_id,provider_customer_id").eq("provider_subscription_id",invoice.subscription_id).maybeSingle();
  if(error)throw error;
  if(!subscription)return false;
  const {data:product,error:productError}=await supabaseAdmin.from("commerce_products").select("work_id,product_type,owner_user_id,billing_interval").eq("id",subscription.product_id).maybeSingle();
  if(productError)throw productError;
  if(!product?.work_id||product.product_type!=="recurring"||product.billing_interval!=="monthly")return false;
  const connection=await getUsableSquareConnection(subscription.owner_user_id);
  if(!event.merchant_id||event.merchant_id!==connection.merchantId||product.owner_user_id!==subscription.owner_user_id)throw new Error("Newsletter refund merchant mismatch");
  const remote=await retrieveSquareSubscription({accessToken:connection.accessToken,subscriptionId:invoice.subscription_id});
  const proof=await retrieveSquareSubscriptionInvoice({accessToken:connection.accessToken,invoiceId:invoice.id});
  if(remote.id!==invoice.subscription_id||remote.customerId!==subscription.provider_customer_id||proof.subscription_id!==remote.id||proof.primary_recipient?.customer_id!==remote.customerId||!Number.isFinite(Date.parse(proof.updated_at??"")))throw new Error("Newsletter refund verification failed");
  if(proof.status!=="REFUNDED"&&proof.status!=="PARTIALLY_REFUNDED")return true;
  // The most recent settled invoice (including a refund racing its payment)
  // alone can revoke the current period. Never extend access on a refund.
  const {data:ledger,error:ledgerError}=await supabaseAdmin.from("commerce_platform_fee_ledger").select("provider_charge_id").eq("subscription_id",subscription.id).in("provider_charge_id",remote.invoiceIds.slice(0,100));
  if(ledgerError)throw ledgerError;
  const settledIds=new Set((ledger??[]).map(row=>row.provider_charge_id));
  if(remote.invoiceIds[0]===invoice.id||remote.invoiceIds.find(id=>settledIds.has(id))===invoice.id){
    const {error:revokeError}=await supabaseAdmin.rpc("parari_apply_newsletter_payment",{p_subscription:remote.id,p_expiry:null,p_version_at:proof.updated_at,p_paid:false});
    if(revokeError)throw revokeError;
  }
  if(proof.status==="REFUNDED"){
    const {error:feeError}=await supabaseAdmin.from("commerce_platform_fee_ledger").update({status:"waived"}).eq("subscription_id",subscription.id).eq("provider_charge_id",invoice.id).eq("status","open");
    if(feeError)throw feeError;
  }
  return true;
}

async function handleSubscriptionUpdated(
  event: SquareWebhookEvent,
): Promise<boolean> {
  const source =
    event.data?.object?.subscription;

  if (!source?.id) {
    return false;
  }

  let {
    data: local,
    error: localError,
  } = await supabaseAdmin
    .from("commerce_subscriptions")
    .select("*")
    .eq(
      "provider_subscription_id",
      source.id,
    )
    .maybeSingle();

  if (localError) {
    throw localError;
  }

  if (
    !local &&
    source.customer_id &&
    source.plan_variation_id
  ) {
    local =
      await ensureCommerceSubscription(
        event,
        {
          id: source.id,
          customerId:
            source.customer_id,
          planVariationId:
            source.plan_variation_id,
          status:
            source.status ?? null,
        },
      );
  }

  if (!local) {
    return false;
  }

  const status =
    String(
      source.status ??
        local.status ??
        "",
    ).toUpperCase();

  const update: Record<
    string,
    unknown
  > = {
    status:
      status || "UNKNOWN",
    canceled_at:
      status === "CANCELED"
        ? new Date().toISOString()
        : null,
    updated_at:
      new Date().toISOString(),
  };

  if (source.customer_id) {
    update.provider_customer_id =
      source.customer_id;
  }

  const { error } =
    await supabaseAdmin
      .from("commerce_subscriptions")
      .update(update)
      .eq("id", local.id);

  if (error) {
    throw error;
  }

  return true;
}

export async function POST(
  request: NextRequest,
) {
  const rawBody = await request.text();
  const signature =
    request.headers.get(
      "x-square-hmacsha256-signature",
    ) ?? "";

  try {
    if (
      !signature ||
      !validSignature(
        rawBody,
        signature,
      )
    ) {
      return NextResponse.json(
        { ok: false },
        { status: 403 },
      );
    }
  } catch (error) {
    console.error(
      "[square/webhook] signature configuration error",
      error,
    );

    return NextResponse.json(
      { ok: false },
      { status: 500 },
    );
  }

  let event: SquareWebhookEvent;

  try {
    event =
      JSON.parse(
        rawBody,
      ) as SquareWebhookEvent;
  } catch {
    return NextResponse.json(
      { ok: false },
      { status: 400 },
    );
  }

  const eventId =
    String(event.event_id ?? "").trim();
  const eventType =
    String(event.type ?? "").trim();

  if (!eventId || !eventType) {
    return NextResponse.json(
      { ok: false },
      { status: 400 },
    );
  }

  const {
    data: existingEvent,
  } = await supabaseAdmin
    .from("square_webhook_events")
    .select("processed_at")
    .eq("event_id", eventId)
    .maybeSingle();

  if (existingEvent?.processed_at) {
    return NextResponse.json({
      ok: true,
      duplicate: true,
    });
  }

  if (!existingEvent) {
    const { error } =
      await supabaseAdmin
        .from("square_webhook_events")
        .insert({
          event_id: eventId,
          event_type: eventType,
          merchant_id:
            event.merchant_id ?? null,
        });

    if (
      error &&
      error.code !== "23505"
    ) {
      console.error(
        "[square/webhook] event insert failed",
        error,
      );
      return NextResponse.json(
        { ok: false },
        { status: 500 },
      );
    }
  }

  try {
    let handled = false;

    if (
      eventType === "payment.updated" ||
      eventType === "payment.created"
    ) {
      const payment =
        event.data?.object?.payment;

      if (
        payment?.status === "COMPLETED" &&
        payment.id &&
        payment.order_id &&
        payment.amount_money?.amount &&
        payment.amount_money.currency
      ) {
        const requiredPayment = {
          id: payment.id,
          order_id: payment.order_id,
          amount_money: {
            amount:
              payment.amount_money.amount,
            currency:
              payment.amount_money.currency,
          },
        };

        handled =
          await handleApplicationPayment({
            eventId,
            merchantId:
              event.merchant_id,
            payment: requiredPayment,
          });

        if (!handled) {
          handled =
            await handleCommercePayment({
              merchantId:
                event.merchant_id,
              payment: requiredPayment,
            });
        }
      }
    } else if (
      eventType === "refund.updated" || eventType === "refund.created"
    ) {
      handled=await handleClassEventRefund(event);
      if(!handled&&eventType==="refund.updated")handled=await handleCommerceRefund(event);
    } else if (
      eventType === "invoice.payment_made"
    ) {
      handled =
        await handleInvoicePaymentMade(
          event,
        );
    } else if (eventType==="invoice.refunded") {
      handled=await handleNewsletterInvoiceRefund(event);
    } else if (
      eventType ===
      "invoice.scheduled_charge_failed"
    ) {
      handled =
        await handleRecurringChargeFailure(
          event,
        );
    } else if (
      eventType === "subscription.updated" ||
      eventType === "subscription.created"
    ) {
      handled =
        await handleSubscriptionUpdated(
          event,
        );
    }

    await markProcessed(eventId);

    return NextResponse.json({
      ok: true,
      handled,
    });
  } catch (error) {
    console.error(
      "[square/webhook] processing failed",
      error,
    );

    return NextResponse.json(
      { ok: false },
      { status: 500 },
    );
  }
}
