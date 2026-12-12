import { NextResponse } from "next/server";
import { getBreakfastAvailability } from "@/lib/breakfast-availability";
import { addDaysToDateKey, isValidDateKey } from "@/lib/date-time";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const month = new URL(request.url).searchParams.get("month") || "";
  if (!/^\d{4}-\d{2}$/.test(month) || !isValidDateKey(`${month}-01`)) {
    return NextResponse.json({ error: "Mese non valido." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }

  const [year, monthNumber] = month.split("-").map(Number);
  const startDate = `${month}-01`;
  const monthEnd = new Date(Date.UTC(year, monthNumber, 0)).toISOString().slice(0, 10);
  // Precarica i primi giorni del mese successivo per le scelte rapide a cavallo del mese.
  const endDate = addDaysToDateKey(monthEnd, 7);

  try {
    const days = await getBreakfastAvailability(startDate, endDate);
    return NextResponse.json({ month, days }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Errore lettura disponibilità colazioni:", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "Non riesco a caricare la disponibilità delle date." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
