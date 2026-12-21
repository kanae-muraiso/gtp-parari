// A missing key inherits; null explicitly suppresses; arrays are local values.
export type Entry = { label: string; value: string };
export type Fields = Partial<Record<string, Entry[] | null>>;
export type Organization = {
  id: string;
  parent_id: string | null;
  name: string;
  kind: string;
  archived: boolean;
  revision: number;
  fields: Fields;
};
export const kinds = {
  company: "法人",
  sole: "個人事業主",
  group: "団体・サークル",
  person: "個人",
  business: "子事業",
};
export const sections = {
  基本情報: {
    legal: "正式名称",
    short: "略称",
    english: "英語名",
    representative: "代表者",
    founded: "設立日",
    number: "法人番号",
  },
  "所在地・連絡先": {
    address: "住所・郵便番号",
    map: "地図URL",
    phone: "電話番号",
    email: "メールアドレス",
    web: "ホームページ",
    social: "SNS",
  },
  "ブランド・紹介文": {
    logo: "ロゴ",
    color: "ブランドカラー",
    summary: "短い紹介文",
    about: "標準の紹介文",
    detail: "詳細な紹介文",
  },
  "担当者・定型文・資料": {
    staff: "担当者・役職",
    signature: "署名",
    greeting: "挨拶文",
    notice: "注意事項",
    file: "資料",
    custom: "自由項目",
  },
};
export const keys = Object.values(sections).flatMap((section) =>
  Object.keys(section),
);
export function resolveFields(
  org: Organization,
  parent?: Organization,
): Fields {
  if (org.parent_id && (parent?.id !== org.parent_id || parent.parent_id))
    throw Error("親事業を確認してください");
  return Object.fromEntries(
    keys.flatMap((key) => {
      const list =
        org.fields[key] === undefined && org.parent_id
          ? parent?.fields[key]
          : org.fields[key];
      return list?.length
        ? [[key, list.map(({ label, value }) => ({ label, value }))]]
        : [];
    }),
  );
}
// Callers must explicitly select fields when taking a publication snapshot.
export function publicationFields(
  org: Organization,
  parent: Organization | undefined,
  selected: string[],
) {
  const fields = resolveFields(org, parent);
  return Object.fromEntries(
    Object.entries(fields).filter(([key]) => selected.includes(key)),
  );
}
