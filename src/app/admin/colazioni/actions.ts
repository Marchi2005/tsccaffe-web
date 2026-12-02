"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { createClient } from "@supabase/supabase-js";
import { isValidAdminSession } from "@/lib/admin-session";

const ALLOWED_STATUSES = ["confirmed", "completed", "cancelled"] as const;
type AdminOrderStatus = (typeof ALLOWED_STATUSES)[number];

function createAdminSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) throw new Error("Configurazione Supabase server mancante.");
  return createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

async function hasAdminSession() {
  const cookieStore = await cookies();
  return isValidAdminSession(cookieStore.get("admin_session")?.value);
}

export async function getColazioneOrders() {
  if (!(await hasAdminSession())) return { success: false as const, message: "Sessione admin scaduta. Accedi di nuovo." };
  try {
    const supabaseAdmin = createAdminSupabase();
    const { data, error } = await supabaseAdmin
      .from("web_orders")
      .select("*")
      .neq("status", "bozza_in_attesa")
      .order("created_at", { ascending: false });
    if (error) throw error;
    return { success: true as const, orders: data || [] };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Errore lettura ordini.";
    console.error("Errore lettura ordini colazione:", message);
    return { success: false as const, message: `Supabase: ${message}` };
  }
}

export async function updateColazioneOrderStatus(id: string, status: AdminOrderStatus) {
  if (!(await hasAdminSession())) {
    return { success: false as const, message: "Sessione admin scaduta. Accedi di nuovo." };
  }
  if (typeof id !== "string" || id.length > 100 || !ALLOWED_STATUSES.includes(status)) {
    return { success: false as const, message: "Richiesta di aggiornamento non valida." };
  }

  let supabaseAdmin;
  try {
    supabaseAdmin = createAdminSupabase();
  } catch (error) {
    const message = error instanceof Error ? error.message : "Configurazione Supabase server mancante.";
    console.error("Configurazione Supabase server mancante per aggiornare un ordine colazione:", message);
    return { success: false as const, message };
  }
  const { data, error } = await supabaseAdmin
    .from("web_orders")
    .update({ status })
    .eq("id", id)
    .select("id,status")
    .maybeSingle();

  if (error) {
    console.error("Errore aggiornamento stato ordine colazione:", error.code, error.message);
    return { success: false as const, message: `Supabase: ${error.message}` };
  }
  if (!data) {
    return { success: false as const, message: "Ordine non trovato: nessuna riga è stata aggiornata." };
  }

  revalidatePath("/admin/colazioni");
  return { success: true as const, status: data.status as AdminOrderStatus };
}
