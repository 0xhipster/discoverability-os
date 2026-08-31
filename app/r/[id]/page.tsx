import { notFound } from "next/navigation";
import { getReport } from "@/lib/reports";
import { ReportView } from "./ReportView";

export const runtime = "nodejs";

export default async function ReportPage({
  params,
}: {
  params: { id: string };
}) {
  const report = await getReport(params.id);

  if (!report) {
    notFound();
  }

  return (
    <main className="min-h-screen">
      <div className="mx-auto max-w-3xl px-6 py-16 sm:py-24">
        <div className="animate-rise flex items-center gap-2 font-mono text-xs uppercase tracking-[0.2em] text-signal">
          <span className="h-1.5 w-1.5 rounded-full bg-signal" />
          DiscoverabilityOS
        </div>
        <div className="mt-2 font-mono text-[11px] text-muted/60">
          Scanned {new Date(report.scannedAt).toLocaleString()}
        </div>
        <ReportView result={report} />
      </div>
    </main>
  );
}
