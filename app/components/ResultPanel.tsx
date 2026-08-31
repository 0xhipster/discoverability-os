"use client";

import type { AnalysisResult } from "@/lib/types";

export function ResultPanel({
  result,
  onDownload,
}: {
  result: AnalysisResult;
  onDownload: () => void;
}) {
  return (
    <div className="animate-rise mt-10 space-y-8">
      <div className="flex flex-col gap-6 rounded-sm border border-line bg-panel p-6 sm:flex-row sm:items-center">
        <ScoreGauge score={result.overallScore} />
        <div className="flex-1">
          <div className="font-mono text-xs uppercase tracking-[0.2em] text-muted">
            {new URL(result.url).hostname}
          </div>
          <div className="mt-1 font-display text-lg font-medium text-paper">
            {result.title}
          </div>
          <p className="mt-2 font-mono text-sm leading-relaxed text-muted">
            {result.summary}
          </p>
          <div className="mt-3 font-mono text-[11px] text-muted/60">
            {result.wordCount.toLocaleString()} words scanned
          </div>
        </div>
      </div>

      <div>
        <h2 className="font-mono text-xs uppercase tracking-[0.2em] text-muted">
          Factor breakdown
        </h2>
        <div className="mt-4 space-y-4">
          {result.factors.map((f) => (
            <div key={f.key} className="rounded-sm border border-line bg-panel p-4">
              <div className="flex items-center justify-between gap-4">
                <span className="font-display text-sm font-medium text-paper">
                  {f.label}
                </span>
                <span
                  className={`font-mono text-sm font-semibold ${scoreColor(f.score)}`}
                >
                  {f.score}
                </span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-line">
                <div
                  className={`h-full rounded-full ${scoreBar(f.score)}`}
                  style={{ width: `${f.score}%` }}
                />
              </div>
              <p className="mt-3 font-mono text-xs leading-relaxed text-muted">
                {f.finding}
              </p>
              {f.evidence.length > 0 && (
                <ul className="mt-2 space-y-1">
                  {f.evidence.map((e, i) => (
                    <li key={i} className="font-mono text-[11px] text-muted/70">
                      · {e}
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-3 border-t border-line pt-2 font-mono text-[10px] leading-relaxed text-muted/50">
                {f.researchNote}
              </p>
            </div>
          ))}
        </div>
      </div>

      {result.penalties.some((p) => p.detected) && (
        <div>
          <h2 className="font-mono text-xs uppercase tracking-[0.2em] text-flag">
            Flags
          </h2>
          <div className="mt-3 space-y-2">
            {result.penalties
              .filter((p) => p.detected)
              .map((p) => (
                <div
                  key={p.label}
                  className="rounded-sm border border-flag/30 bg-flag/5 p-3 font-mono text-xs text-paper/90"
                >
                  <span className="text-flag">{p.label}:</span> {p.note}
                </div>
              ))}
          </div>
        </div>
      )}

      <div className="rounded-sm border border-line bg-panel p-5">
        <div className="flex items-center justify-between">
          <h2 className="font-mono text-xs uppercase tracking-[0.2em] text-muted">
            llms.txt output
          </h2>
          <button
            onClick={onDownload}
            className="rounded-sm border border-signal/40 px-4 py-1.5 font-mono text-xs text-signal transition hover:bg-signal/10"
          >
            Download ↓
          </button>
        </div>
        <pre className="mt-4 max-h-64 overflow-auto whitespace-pre-wrap font-mono text-[11px] leading-relaxed text-muted">
          {result.llmsTxt}
        </pre>
      </div>
    </div>
  );
}

function ScoreGauge({ score }: { score: number }) {
  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (score / 100) * circumference;
  const color =
    score >= 70 ? "#5EEAD4" : score >= 40 ? "#F2B84B" : "#E8604C";

  return (
    <div className="relative flex h-28 w-28 shrink-0 items-center justify-center">
      <svg width="112" height="112" className="-rotate-90">
        <circle cx="56" cy="56" r={radius} stroke="#1F2A30" strokeWidth="8" fill="none" />
        <circle
          cx="56"
          cy="56"
          r={radius}
          stroke={color}
          strokeWidth="8"
          fill="none"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          style={{ transition: "stroke-dashoffset 0.8s ease-out" }}
        />
      </svg>
      <div className="absolute flex flex-col items-center">
        <span className="font-display text-2xl font-semibold text-paper">
          {score}
        </span>
        <span className="font-mono text-[10px] uppercase tracking-widest text-muted">
          GEO score
        </span>
      </div>
    </div>
  );
}

function scoreColor(score: number) {
  if (score >= 70) return "text-signal";
  if (score >= 40) return "text-amber";
  return "text-flag";
}

function scoreBar(score: number) {
  if (score >= 70) return "bg-signal";
  if (score >= 40) return "bg-amber";
  return "bg-flag";
}
