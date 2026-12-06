import { readTvLiteSnapshot, tvLiteJson } from "@/lib/rooms/tv-lite-server";

export const dynamic = "force-dynamic";

export async function GET() {
  const snapshot = await readTvLiteSnapshot();
  if (!snapshot.ok) return tvLiteJson(snapshot, snapshot.status);
  return tvLiteJson(snapshot);
}
