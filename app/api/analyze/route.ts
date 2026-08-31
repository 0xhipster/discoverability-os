import { NextRequest, NextResponse } from "next/server";
import { scrapePage } from "@/lib/scrape";
import { analyzePage } from "@/lib/scoring";
import { saveReport } from "@/lib/reports";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const url = typeof body?.url === "string" ? body.url : "";

    if (!url || url.trim().length === 0) {
      return NextResponse.json({ error: "Enter a URL to scan." }, { status: 400 });
    }

    console.log(`[scan] start — ${url}`);
    const page = await scrapePage(url);
    console.log(`[scan] scraped "${page.title}" — ${page.wordCount} words`);

    const result = await analyzePage(page);

    try {
      result.id = await saveReport(result);
      console.log(`[scan] saved report — id=${result.id}`);
    } catch (saveErr) {
      console.error("[scan] failed to save report:", saveErr);
    }

    console.log(`[scan] done — score=${result.overallScore}`);
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Something went wrong.";
    console.error(`[scan] failed: ${message}`);
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
