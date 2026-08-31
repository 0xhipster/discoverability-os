"use client";

import { useState } from "react";
import type { AnalysisResult } from "@/lib/types";
import { ResultPanel } from "./components/ResultPanel";

type Status = "idle" | "scanning" | "error" | "done";

const SCAN_LOG = [
  "resolving host…",
  "fetching document…",
  "stripping nav / footer / scripts…",
  "extracting readable text…",
  "scanning for statistics, citations, quotes…",
  "scoring against GEO-bench factors…",
];

export default function Home() {
  const [url, setUrl] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [logIndex, setLogIndex] = useState(0);
  const [error, setError] = useState("");
  const [result, setResult] = useState<AnalysisResult | null>(null);

  async function handleScan(e: React.FormEvent) {
    e.preventDefault();
    if (!url.trim()) return;

    setStatus("scanning");
    setError("");
    setResult(null);
    setLogIndex(0);

    const interval = setInterval(() => {
      setLogIndex((i) => (i < SCAN_LOG.length - 1 ? i + 1 : i));
    }, 550);

    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Scan failed.");
      }

      clearInterval(interval);
      setResult(data as AnalysisResult);
      setStatus("done");
    } catch (err) {
      clearInterval(interval);
      setError(err instanceof Error ? err.message : "Scan failed.");
      setStatus("error");
    }
  }

  function downloadLlmsTxt() {
    if (!result) return;
    const blob = new Blob([result.llmsTxt], { type: "text/markdown" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "llms.txt";
    link.click();
  }

  return (
    <main className="min-h-screen">
      <div className="mx-auto max-w-3xl px-6 py-16 sm:py-24">
        <Header />

        <form onSubmit={handleScan} className="mt-12">
          <label
            htmlFor="url"
            className="block font-mono text-xs uppercase tracking-[0.2em] text-muted"
          >
            Target URL
          </label>
          <div className="mt-3 flex flex-col gap-3 sm:flex-row">
            <input
              id="url"
              type="text"
              placeholder="yourproduct.com/landing-page"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              disabled={status === "scanning"}
              className="flex-1 rounded-sm border border-line bg-panel px-4 py-3 font-mono text-sm text-paper placeholder:text-muted/60 outline-none focus:border-signal focus:ring-1 focus:ring-signal disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={status === "scanning" || !url.trim()}
              className="whitespace-nowrap rounded-sm bg-signal px-6 py-3 font-mono text-sm font-medium text-ink transition hover:bg-signal/90 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {status === "scanning" ? "Scanning…" : "Run scan →"}
            </button>
          </div>
        </form>

        {status === "scanning" && <ScanningPanel logIndex={logIndex} />}
        {status === "error" && <ErrorPanel message={error} />}
        {status === "done" && result && (
          <>
            {result.id && <PermalinkBanner id={result.id} />}
            <ResultPanel result={result} onDownload={downloadLlmsTxt} />
          </>
        )}

        {status === "idle" && <IdleHint />}
      </div>
    </main>
  );
}

function Header() {
  return (
    <div className="animate-rise">
      <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.2em] text-signal">
        <span className="h-1.5 w-1.5 rounded-full bg-signal" />
        DiscoverabilityOS
      </div>
      <h1 className="mt-4 font-display text-4xl font-semibold leading-tight sm:text-5xl">
        Will an AI engine{" "}
        <span className="text-signal">quote this page</span>, or skip it?
      </h1>
      <p className="mt-4 max-w-xl font-mono text-sm leading-relaxed text-muted">
        Paste a URL. This scores it against the factors Princeton's GEO-bench
        study (KDD 2024) found actually move visibility inside AI answer
        engines — statistics, citations, quotes, and factual density. Then it
        outputs an <span className="text-paper">llms.txt</span> file ready
        for AI crawlers.
      </p>
    </div>
  );
}

function IdleHint() {
  return (
    <div className="mt-10 flex items-center gap-2 font-mono text-xs text-muted/70">
      <span className="cursor-blink" />
      <span>waiting for a target</span>
    </div>
  );
}

function ScanningPanel({ logIndex }: { logIndex: number }) {
  return (
    <div className="animate-rise mt-8 overflow-hidden rounded-sm border border-line bg-panel">
      <div className="relative h-0.5 w-full overflow-hidden bg-line">
        <div className="absolute h-full w-1/3 bg-signal animate-[scanline_1.4s_ease-in-out_infinite]" />
      </div>
      <div className="space-y-2 p-5 font-mono text-xs text-muted">
        {SCAN_LOG.map((line, i) => (
          <div
            key={line}
            className={`transition-opacity duration-300 ${
              i <= logIndex ? "opacity-100" : "opacity-20"
            }`}
          >
            <span className="text-signal">$</span> {line}
            {i === logIndex && <span className="cursor-blink" />}
          </div>
        ))}
      </div>
    </div>
  );
}

function ErrorPanel({ message }: { message: string }) {
  return (
    <div className="animate-rise mt-8 rounded-sm border border-flag/40 bg-flag/10 p-5">
      <div className="font-mono text-xs uppercase tracking-[0.15em] text-flag">
        Scan failed
      </div>
      <p className="mt-2 font-mono text-sm text-paper/90">{message}</p>
    </div>
  );
}

function PermalinkBanner({ id }: { id: string }) {
  const [copied, setCopied] = useState(false);
  const href = `/r/${id}`;

  function copyLink() {
    const full = `${window.location.origin}${href}`;
    navigator.clipboard.writeText(full);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <div className="animate-rise mt-8 flex items-center justify-between gap-4 rounded-sm border border-signal/30 bg-signal/5 px-4 py-3 font-mono text-xs">
      <span className="text-muted">
        Saved · permalink{" "}
        <a href={href} className="text-signal underline underline-offset-2">
          {href}
        </a>
      </span>
      <button
        onClick={copyLink}
        className="whitespace-nowrap rounded-sm border border-signal/40 px-3 py-1 text-signal transition hover:bg-signal/10"
      >
        {copied ? "Copied ✓" : "Copy link"}
      </button>
    </div>
  );
}
