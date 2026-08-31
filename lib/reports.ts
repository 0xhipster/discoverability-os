import { randomUUID } from "crypto";
import { getDb } from "./mongodb";
import type { AnalysisResult } from "./types";

export interface StoredReport extends AnalysisResult {
  id: string;
}

export async function saveReport(result: AnalysisResult): Promise<string> {
  const id = randomUUID();
  const db = await getDb();
  await db.collection<StoredReport>("reports").insertOne({ ...result, id });
  return id;
}

export async function getReport(id: string): Promise<StoredReport | null> {
  const db = await getDb();
  const doc = await db.collection<StoredReport>("reports").findOne(
    { id },
    { projection: { _id: 0 } }
  );
  return doc ?? null;
}
