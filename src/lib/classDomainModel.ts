/**
 * CLASS's target domain model.
 *
 * A Course may contain Courses or Classes. A Class is one dated execution with
 * its own time and place. This module defines the shape and inheritance rules;
 * it does not define a storage format or replace the current database model.
 */

export type CourseAudience = "adult" | "minor" | "all";
export type ApplicationRoute = "direct" | "briefing_then_apply";
export type ReviewPolicy = "automatic" | "operator";
export type TestPolicy = "none" | "required" | "optional";
export type PaymentMethod = "free" | "onsite" | "bank_transfer" | "credit_card";
export type PaymentRecordMethod = "none" | "unspecified" | "onsite" | "bank_transfer" | "credit_card";
export type PaymentProvider = "manual" | "parari" | "stripe" | "square" | "unknown";

export type ClassLocation =
  | { kind: "onsite"; name: string; address?: string }
  | { kind: "online"; name?: string; meetingUrl?: string }
  | { kind: "hybrid"; name: string; address?: string; meetingUrl?: string }
  | { kind: "other"; description: string };

export type PriceDefinition =
  | { kind: "free" }
  | { kind: "per_class"; amountYen: number }
  | { kind: "monthly"; amountYen: number; includedVisits?: number }
  | { kind: "fixed_term"; amountYen: number; installments?: number };

export type ApplicationFieldDefinition = {
  field: string;
  visibility: "required" | "optional" | "hidden";
};

export type DocumentReference = {
  id: string;
  title: string;
  url?: string;
  purpose: "guide" | "terms" | "materials" | "other";
};

/** Values are partial overrides. The nearest ancestor with an explicit value wins. */
export type CourseSettings = {
  audience: CourseAudience;
  applicationRoute: ApplicationRoute;
  review: ReviewPolicy;
  test: TestPolicy;
  termsRequired: boolean;
  termsText?: string;
  price: PriceDefinition;
  paymentMethods: PaymentMethod[];
  applicationFields: ApplicationFieldDefinition[];
  documents: DocumentReference[];
};

export type CourseNode = {
  kind: "course";
  id: string;
  parentCourseId: string | null;
  name: string;
  settings: Partial<CourseSettings>;
  /** Optional rule used to create dated child Classes. */
  generationRule?: Record<string, unknown>;
  children: CourseTreeNode[];
};

export type ClassNode = {
  kind: "class";
  id: string;
  parentCourseId: string;
  name: string;
  /** One local date and time in Asia/Tokyo. */
  sessionOn: string;
  startsAt: string;
  durationMinutes: number;
  location: ClassLocation;
  capacity?: number;
  settings: Partial<CourseSettings>;
};

export type CourseTreeNode = CourseNode | ClassNode;

export type EffectiveClassDesign = {
  coursePath: CourseNode[];
  classNode: ClassNode;
  settings: CourseSettings;
};

/** The design version used at application time is immutable for that enrollment. */
export type CourseDesignRevision = {
  id: string;
  rootCourseId: string;
  version: number;
  snapshot: CourseNode;
  capturedAt: string;
};

/** Money movement is recorded separately from course settings and permissions. */
export type ClassPaymentRecord = {
  id: string;
  enrollmentId?: string;
  admissionCaseId?: string;
  applicationEntryId?: string;
  courseId?: string;
  occurrenceId?: string;
  designRevisionId?: string;
  method: PaymentRecordMethod;
  provider: PaymentProvider;
  amountYen?: number;
  status: "not_required" | "unpaid" | "pending" | "reported" | "paid" | "failed" | "refunded" | "waived";
  externalReference?: string;
  recordedAt?: string;
  paidAt?: string;
};

export type ClassParticipationDecision = {
  enrollmentStatus: "pending" | "active" | "ended";
  admissionApproved: boolean;
  termsAccepted: boolean;
  paymentSatisfied: boolean;
};

/** A derived answer for operations; it is not an independently editable grant. */
export function canParticipate(decision: ClassParticipationDecision): boolean {
  return decision.enrollmentStatus === "active" && decision.admissionApproved &&
    decision.termsAccepted && decision.paymentSatisfied;
}

/** Resolve each setting independently, from the highest course to the class. */
export function resolveClassSettings(
  coursePath: readonly CourseNode[],
  classNode: ClassNode,
  defaults: CourseSettings,
): CourseSettings {
  const resolved = { ...defaults };
  for (const node of [...coursePath, classNode]) {
    for (const key of Object.keys(node.settings) as (keyof CourseSettings)[]) {
      const value = node.settings[key];
      if (value !== undefined) {
        // Copy mutable collections so consumers cannot mutate an ancestor's draft.
        Object.assign(resolved, { [key]: Array.isArray(value) ? [...value] : value });
      }
    }
  }
  return resolved;
}

/**
 * Reject malformed hierarchy links early. Class nodes are leaves by type and
 * must be direct children of exactly one Course.
 */
export function validateCourseTree(root: CourseNode): string[] {
  const issues: string[] = [];
  const seen = new Set<string>();

  function visit(node: CourseTreeNode, expectedParentId: string | null) {
    if (!node.id.trim()) issues.push("IDが空のコースまたはクラスがあります。");
    if (seen.has(node.id)) issues.push("同じIDが複数のコースまたはクラスで使われています。");
    seen.add(node.id);

    if (node.kind === "course") {
      if (node.parentCourseId !== expectedParentId) {
        issues.push(`${node.name || "名称未設定のコース"}の親コースが階層と一致しません。`);
      }
      for (const child of node.children) visit(child, node.id);
      return;
    }

    if (node.parentCourseId !== expectedParentId) {
      issues.push(`${node.name || "名称未設定のクラス"}の親コースが階層と一致しません。`);
    }
    const dateParts = node.sessionOn.split("-").map(Number);
    const dateIsValid = dateParts.length === 3 && dateParts.every(Number.isFinite) &&
      new Date(Date.UTC(dateParts[0], dateParts[1] - 1, dateParts[2])).toISOString().slice(0, 10) === node.sessionOn;
    if (!dateIsValid || !/^([01]\d|2[0-3]):[0-5]\d$/.test(node.startsAt)) {
      issues.push(`${node.name || "名称未設定のクラス"}に実施日時がありません。`);
    }
    if (!Number.isInteger(node.durationMinutes) || node.durationMinutes < 5 || node.durationMinutes > 1440) {
      issues.push(`${node.name || "名称未設定のクラス"}の時間は5分から24時間の範囲で設定してください。`);
    }
    if (node.capacity !== undefined && (!Number.isInteger(node.capacity) || node.capacity < 1)) {
      issues.push(`${node.name || "名称未設定のクラス"}の定員は1以上の整数にしてください。`);
    }
  }

  if (root.parentCourseId !== null) issues.push("最上位コースの親コースは空にしてください。");
  visit(root, null);
  return issues;
}
