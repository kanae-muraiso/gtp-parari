// STEP 2: New APPLICATION submissions require a verified PARARI member.
// Do not use this switch to block already-issued guest verification, claim,
// status, cancellation, passes, delivery or payment of existing applications.
export const NEW_GUEST_APPLICATIONS_ENABLED: boolean = false;

export const APPLICATION_REGISTRATION_REQUIRED =
  "お申し込みにはPARARI登録・ログインが必要です。";

type MemberIdentity = {
  email?: string | null;
  email_confirmed_at?: string | null;
  is_anonymous?: boolean;
} | null | undefined;

export function isVerifiedParariMember(user: MemberIdentity): boolean {
  return Boolean(user && !user.is_anonymous && user.email?.trim() && user.email_confirmed_at);
}

export function verifiedMemberEmail(user: MemberIdentity): string | null {
  return isVerifiedParariMember(user) ? user!.email!.trim().toLowerCase() : null;
}
