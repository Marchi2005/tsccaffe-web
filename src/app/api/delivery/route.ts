import { NextRequest, NextResponse } from "next/server";
import { calculateDeliveryTariff, DELIVERY_ORIGIN, formatRouteDistance } from "@/lib/delivery-pricing";
import { signDeliveryPayload, verifyDeliveryPayload, type DeliverySuggestionPayload } from "@/lib/delivery-security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const API_KEY = () => process.env.ORS_API_KEY || process.env.OPENROUTESERVICE_API_KEY;
const ORS_BASE = "https://api.heigit.org/openrouteservice";
const GEOCODER_BASE = "https://api.heigit.org/pelias/v1";

async function orsFetch(url: string, init: RequestInit = {}) {
  const key = API_KEY();
  if (!key) throw new Error("ORS_API_KEY_NOT_CONFIGURED");
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8_000);
  try {
    return await fetch(url, {
      ...init,
      signal: controller.signal,
      cache: "no-store",
      headers: { Authorization: key, Accept: "application/json", ...init.headers },
    });
  } finally {
    clearTimeout(timeout);
  }
}

export async function GET(request: NextRequest) {
  const query = request.nextUrl.searchParams.get("q")?.trim() || "";
  if (query.length < 3 || query.length > 120) return NextResponse.json({ suggestions: [] });
  if (!API_KEY()) return NextResponse.json({ error: "Servizio indirizzi non configurato." }, { status: 503 });

  try {
    const params = new URLSearchParams({
      text: query,
      "focus.point.lat": String(DELIVERY_ORIGIN.latitude),
      "focus.point.lon": String(DELIVERY_ORIGIN.longitude),
      "boundary.country": "ITA",
      layers: "address,venue",
      size: "5",
    });
    let response = await orsFetch(`${GEOCODER_BASE}/autocomplete?${params}`);
    if (!response.ok) return NextResponse.json({ error: "Ricerca indirizzi temporaneamente non disponibile." }, { status: 503 });
    let data = await response.json();
    let features = Array.isArray(data.features) ? data.features : [];

    // Il type-ahead può non trovare un risultato completo mentre il cliente digita;
    // in quel caso proviamo anche la ricerca testuale, senza filtro geografico locale.
    if (features.length === 0) {
      response = await orsFetch(`${GEOCODER_BASE}/search?${params}`);
      if (!response.ok) return NextResponse.json({ error: "Ricerca indirizzi temporaneamente non disponibile." }, { status: 503 });
      data = await response.json();
      features = Array.isArray(data.features) ? data.features : [];
    }
    const suggestions = features.flatMap((feature: unknown) => {
      if (!feature || typeof feature !== "object") return [];
      const candidate = feature as { properties?: { label?: unknown }; geometry?: { coordinates?: unknown } };
      const label = typeof candidate.properties?.label === "string" ? candidate.properties.label : "";
      const coordinates = candidate.geometry?.coordinates;
      if (!label || !Array.isArray(coordinates) || coordinates.length < 2) return [];
      const longitude = Number(coordinates[0]);
      const latitude = Number(coordinates[1]);
      if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || latitude < 35 || latitude > 48 || longitude < 6 || longitude > 19) return [];
      const address = label.trim();
      const token = signDeliveryPayload({ purpose: "delivery-suggestion", address, latitude, longitude, expiresAt: Date.now() + 5 * 60_000 });
      return [{ label: address, token }];
    });
    return NextResponse.json({ suggestions }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Errore ricerca indirizzi:", error);
    return NextResponse.json({ error: "Ricerca indirizzi temporaneamente non disponibile." }, { status: 503 });
  }
}

async function getRouteDistance(profile: "cycling-electric" | "driving-car", suggestion: DeliverySuggestionPayload): Promise<number | null> {
  const response = await orsFetch(`${ORS_BASE}/v2/directions/${profile}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      coordinates: [
        [DELIVERY_ORIGIN.longitude, DELIVERY_ORIGIN.latitude],
        [suggestion.longitude, suggestion.latitude],
      ],
      instructions: false,
    }),
  });
  if (response.status === 400 || response.status === 404) return null;
  if (!response.ok) throw new Error(`ORS_ROUTE_${response.status}`);
  const data = await response.json();
  const distance = Number(data?.routes?.[0]?.summary?.distance);
  return Number.isFinite(distance) && distance > 0 ? distance : null;
}

export async function POST(request: NextRequest) {
  if (!API_KEY()) return NextResponse.json({ error: "Calcolo consegna non configurato." }, { status: 503 });
  try {
    const body = await request.json();
    const suggestion = typeof body?.suggestionToken === "string"
      ? verifyDeliveryPayload<DeliverySuggestionPayload>(body.suggestionToken, "delivery-suggestion")
      : null;
    if (!suggestion) return NextResponse.json({ error: "Seleziona nuovamente l'indirizzo." }, { status: 400 });

    const [bikeDistance, carDistance] = await Promise.all([
      getRouteDistance("cycling-electric", suggestion),
      getRouteDistance("driving-car", suggestion),
    ]);
    if (!carDistance) return NextResponse.json({ error: "Non riesco a calcolare il percorso per questo indirizzo." }, { status: 422 });
    const tariff = calculateDeliveryTariff(carDistance, bikeDistance);
    if (!tariff) return NextResponse.json({ error: "Ci dispiace, questo indirizzo è fuori dalla nostra zona di consegna (massimo 8,5 km su strada). Puoi inserire un altro indirizzo oppure scegliere “Ritiro” per ritirare l’ordine in sede." }, { status: 422 });

    const quoteToken = signDeliveryPayload({
      purpose: "delivery-quote",
      address: suggestion.address,
      fee: tariff.fee,
      carDistanceMeters: tariff.carDistanceMeters,
      bikeDistanceMeters: tariff.bikeDistanceMeters,
      vehicle: tariff.vehicle,
      expiresAt: Date.now() + 10 * 60_000,
    });
    return NextResponse.json({
      quoteToken,
      address: suggestion.address,
      fee: tariff.fee,
      distance: formatRouteDistance(tariff.vehicle === "bici elettrica" ? tariff.bikeDistanceMeters! : tariff.carDistanceMeters),
      vehicle: tariff.vehicle,
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Errore calcolo consegna:", error);
    return NextResponse.json({ error: "Calcolo consegna temporaneamente non disponibile. Riprova o scegli il ritiro." }, { status: 503 });
  }
}
