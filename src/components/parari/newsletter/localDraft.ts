import {
  issueData,
  unpack,
  type Draft,
  type Destination,
} from "@/lib/parari/newsletter/edition";
export type Setup = {
  title: string;
  publisher: string;
  org: string;
  intro: string;
  audience: Destination;
  frequency?: "weekly"|"manual";
  publishDay?:string;
  publishTime?:string;
  fee: "free" | "later" | "paid";
  price: string;
  shape: number;
  sample: number;
  draft: Draft;
  step: number;
  custom: boolean;
  open: boolean;
  edited: boolean;
};
type Saved = Omit<Setup, "draft"> & {
  source: string;
  ack: boolean;
  stamp: string;
};
export function encodeSetup({ draft, ...rest }: Setup, stamp: string): Saved {
  const { source, ack } = issueData(draft, 0, false);
  return { ...rest, source, ack, stamp };
}
export function decodeSetup({ source, ack, stamp, ...rest }: Saved) {
  return { setup: { ...rest, draft: unpack(source, ack) }, stamp };
}
export async function localDraft(key: string, save?: Saved, expected?: string) {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("parari-newsletter-preparation", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("drafts");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise<Saved | undefined>((resolve, reject) => {
      const tx = db.transaction("drafts", save ? "readwrite" : "readonly");
      const store = tx.objectStore("drafts");
      const req = store.get(key);
      tx.onabort = () => reject(Error("保存できませんでした。"));
      tx.oncomplete = () => resolve(req.result);
      req.onsuccess = () => {
        if (!save) return;
        if (req.result?.stamp !== expected) {
          reject(
            Error(
              "別の画面で更新されています。この画面の原稿をコピーしてから開き直してください。",
            ),
          );
          tx.abort();
          return;
        }
        store.put(save, key);
      };
    });
  } finally {
    db.close();
  }
}
