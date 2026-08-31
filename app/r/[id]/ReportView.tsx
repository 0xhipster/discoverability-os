"use client";

import type { AnalysisResult } from "@/lib/types";
import { ResultPanel } from "@/app/components/ResultPanel";

export function ReportView({ result }: { result: AnalysisResult }) {
  function downloadLlmsTxt() {
    const blob = new Blob([result.llmsTxt], { type: "text/markdown" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "llms.txt";
    link.click();
  }

  return <ResultPanel result={result} onDownload={downloadLlmsTxt} />;
}
