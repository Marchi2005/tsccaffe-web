"use server";

import { createClient } from '@supabase/supabase-js';
import { revalidatePath } from 'next/cache';

// Inizializziamo Supabase con la chiave con privilegi massimi (bypassa RLS)
const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

// 1. Legge tutti gli orari (Settimanali e Speciali)
export async function getSchedules() {
  const { data: weekly, error: wErr } = await supabaseAdmin.from('weekly_hours').select('*').order('day_of_week');
  const { data: special, error: sErr } = await supabaseAdmin.from('special_closures').select('*').order('closure_date');
  const { data: breakfastUnavailable, error: bErr } = await supabaseAdmin
    .from('breakfast_unavailable_dates')
    .select('*')
    .order('unavailable_date');
  
  if (wErr) throw new Error(wErr.message);
  if (sErr) throw new Error(sErr.message);
  if (bErr) throw new Error(bErr.message);

  return { weekly, special, breakfastUnavailable };
}

// 2. Aggiorna l'intera settimana
export async function updateWeeklyHours(weeklyData: any[]) {
  const { error } = await supabaseAdmin.from('weekly_hours').upsert(weeklyData);
  if (error) throw new Error(error.message);
  
  revalidatePath('/'); // Forza l'aggiornamento della cache per la home pubblica
  return { success: true };
}

// 3. Aggiunge una data speciale (chiusura o orario diverso)
export async function addSpecialClosure(date: string, reason: string) {
  const { error } = await supabaseAdmin.from('special_closures').insert([
    { closure_date: date, reason }
  ]);
  
  if (error) throw new Error(error.message);
  revalidatePath('/');
  return { success: true };
}

// 4. Rimuove una data speciale
export async function deleteSpecialClosure(id: number) {
  const { error } = await supabaseAdmin.from('special_closures').delete().eq('id', id);
  if (error) throw new Error(error.message);
  
  revalidatePath('/');
  return { success: true };
}

// 5. Aggiunge MOLTE date speciali in un colpo solo (per i periodi di ferie)
export async function addMultipleSpecialClosures(closures: { closure_date: string, reason: string }[]) {
  const { error } = await supabaseAdmin.from('special_closures').insert(closures);
  
  if (error) throw new Error(error.message);
  revalidatePath('/');
  return { success: true };
}

function isValidIsoDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

// Registra date in cui il locale resta aperto, ma non accetta prenotazioni colazione.
export async function addBreakfastUnavailableDates(dates: { unavailable_date: string, reason: string }[]) {
  if (!Array.isArray(dates) || dates.length === 0 || dates.length > 500) {
    throw new Error('Intervallo date non valido.');
  }
  if (dates.some((entry) => !entry || !isValidIsoDate(entry.unavailable_date))) {
    throw new Error('Una o più date non sono valide.');
  }

  const uniqueDates = [...new Map(dates.map((entry) => [entry.unavailable_date, entry])).values()];
  const { error } = await supabaseAdmin
    .from('breakfast_unavailable_dates')
    .upsert(uniqueDates, { onConflict: 'unavailable_date' });
  if (error) throw new Error(error.message);

  revalidatePath('/admin/orari');
  return { success: true };
}

export async function deleteBreakfastUnavailableDate(id: number) {
  if (!Number.isSafeInteger(id) || id <= 0) throw new Error('Data non valida.');
  const { error } = await supabaseAdmin
    .from('breakfast_unavailable_dates')
    .delete()
    .eq('id', id);
  if (error) throw new Error(error.message);

  revalidatePath('/admin/orari');
  return { success: true };
}
