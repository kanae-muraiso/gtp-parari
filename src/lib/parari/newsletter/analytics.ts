// 2026-12-16 JST — PART: Author-only operational aggregates (not manuscript data).
export const analyticsPageSize=12;
export type IssueMetrics={publishedAt:string;recipients:number;opened:number;confirmed:number};
export type AnalyticsRow={issueId:string;title:string;metrics:IssueMetrics|null};
export type NewsletterAnalytics={subscribers:number;totalIssues:number;page:number;pageSize:number;rows:AnalyticsRow[];asOf:string};
export function percent(count:number,recipients:number):number|null {
  return recipients>0?Math.round(count*1000/recipients)/10:null;
}
