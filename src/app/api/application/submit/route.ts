import { classEventScheduleText, classEventKind, classEventLabels, type ClassEventSettings } from "@/lib/classEvents";
import { classAdmissionMail } from "@/lib/classAdmissionMail";
// src/app/api/application/submit/route.ts
// 2026-09-17 JST
//
// Authenticated member adapter for the shared APPLICATION submit service.

import {
  NextRequest,
  NextResponse,
} from "next/server";

import {
  CHECK_IN_SUBMISSION_CLOSED_MESSAGE,
  inspectApplicationCheckInGate,
} from "@/features/application/server/checkInGate";
import {
  submitApplication,
} from "@/features/application/server/submitApplication";
import {
  createSquareCheckoutForEntry,
} from "@/features/application/server/squareApplicationPayment";
import { supabaseAdmin } from "@/lib/billing/supabaseAdmin";
import { isVerifiedParariMember, APPLICATION_REGISTRATION_REQUIRED } from "@/features/application/domain/registrationPolicy";

function getBearerToken(
  request: NextRequest,
): string | null {
  const authorization =
    request.headers.get("authorization") ?? "";
  const match = authorization.match(
    /^Bearer\s+(.+)$/i,
  );

  return match?.[1]?.trim() || null;
}

export async function POST(
  request: NextRequest,
) {
  try {
    const token = getBearerToken(request);

    if (!token) {
      return NextResponse.json(
        {
          ok: false,
          message:
            "お申し込みにはログインが必要です。",
        },
        { status: 401 },
      );
    }

    const {
      data: { user },
      error: userError,
    } = await supabaseAdmin.auth.getUser(token);

    if (userError || !user) {
      return NextResponse.json(
        {
          ok: false,
          message:
            "ログイン情報を確認できませんでした。",
        },
        { status: 401 },
      );
    }

    if (!isVerifiedParariMember(user)) {
      return NextResponse.json({ ok: false, code: "VERIFIED_EMAIL_REQUIRED", message: APPLICATION_REGISTRATION_REQUIRED }, { status: 403 });
    }

    const body =
      (await request
        .json()
        .catch(() => null)) as
        | {
            applicationId?: unknown;
            formSubmissionId?: unknown;
            occurrenceId?: unknown;
            answers?: unknown;
            sourceContext?: unknown;
          }
        | null;

    const applicationId =
      typeof body?.applicationId === "string"
        ? body.applicationId
        : "";
    const occurrenceId =
      typeof body?.occurrenceId === "string"
        ? body.occurrenceId
        : "";

    const checkInGate =
      await inspectApplicationCheckInGate({
        applicationId,
        occurrenceId,
      });

    if (checkInGate.closed) {
      return NextResponse.json(
        {
          ok: false,
          message:
            CHECK_IN_SUBMISSION_CLOSED_MESSAGE,
        },
        { status: 409 },
      );
    }

    const result = await submitApplication({
      applicationId,
      formSubmissionId:
        typeof body?.formSubmissionId === "string"
          ? body.formSubmissionId
          : "",
      occurrenceId,
      answers: body?.answers,
      sourceContext:
        body?.sourceContext &&
        typeof body.sourceContext === "object" &&
        !Array.isArray(body.sourceContext)
          ? body.sourceContext as {
              path?: unknown;
              title?: unknown;
            }
          : null,
      identity: {
        kind: "member",
        userId: user.id,
      },
    });

    if (result.ok === false) {
      return NextResponse.json(
        {
          ok: false,
          message: result.message,
        },
        { status: result.status },
      );
    }

    const entry =
      result.entry &&
      typeof result.entry === "object" &&
      !Array.isArray(result.entry)
        ? result.entry as Record<string, unknown>
        : null;

    const snapshot =
      entry?.application_snapshot &&
      typeof entry.application_snapshot === "object" &&
      !Array.isArray(entry.application_snapshot)
        ? entry.application_snapshot as Record<string, unknown>
        : null;

    let checkoutUrl: string | null = null;
    let checkoutMessage: string | null = null;

    if (
      typeof entry?.id === "string" &&
      entry.payment_status === "unpaid" &&
      snapshot?.payment_method === "parari"
    ) {
      try {
        const checkout =
          await createSquareCheckoutForEntry(
            entry.id,
          );

        checkoutUrl = checkout.url;
      } catch (checkoutError) {
        console.error(
          "[APPLICATION submit] Square checkout failed:",
          checkoutError,
        );

        checkoutMessage =
          "申込は受け付けましたが、Square決済を開始できませんでした。もう一度お支払いをお試しください。";
      }
    }

    if (snapshot?.class_event && typeof snapshot.class_event === "object" && user.email && typeof entry?.id === "string") {
      const event = snapshot.class_event as ClassEventSettings;
      await classAdmissionMail(user.email, classEventLabels[classEventKind(event)] + "申込受付 · " + String(snapshot.title ?? ""),
        [...classEventScheduleText(event),
          new URL("/class-event/" + applicationId.trim(), request.nextUrl.origin).href].join("\n"),
        "class-event-registration-" + entry.id);
    }

    return NextResponse.json({
      ok: true,
      entry: result.entry,
      checkout_url: checkoutUrl,
      checkout_message: checkoutMessage,
    });
  } catch (error) {
    console.error(
      "POST /api/application/submit failed:",
      error,
    );

    return NextResponse.json(
      {
        ok: false,
        message:
          "お申し込みを完了できませんでした。",
      },
      { status: 500 },
    );
  }
}
