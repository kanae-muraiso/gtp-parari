import Link from "next/link";
import ParariManifesto from "@/components/parari/Manifesto";

export const metadata = { title: "PARARI Manifesto | PARARI" };

export default function ManifestoPage() {
  return (
    <main className="min-h-screen bg-[#f7f4ee] text-neutral-900">
      <div className="mx-auto max-w-5xl px-6 pt-8">
        <Link href="/my/settings" className="text-sm font-medium text-neutral-700 underline underline-offset-4">← 設定 / Settings</Link>
      </div>
      <ParariManifesto />
    </main>
  );
}
