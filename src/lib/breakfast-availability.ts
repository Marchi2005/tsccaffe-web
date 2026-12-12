import { createClient } from "@supabase/supabase-js";
import { TIMES } from "@/lib/schemas";
import { addDaysToDateKey, isValidDateKey } from "@/lib/date-time";

const MAX_RANGE_DAYS = 62;

type WeeklyHours = {
  day_of_week: number;
  is_closed: boolean;
  morning_open: string | null;
  morning_close: string | null;
};

export type BreakfastDayAvailability = {
  available: boolean;
  times: string[];
  reason: string | null;
};

function createSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) throw new Error("Configurazione Supabase server mancante.");
  return createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

function dateKeyDayOfWeek(dateKey: string) {
  const [year, month, day] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

function getDefaultWeeklyHours(dayOfWeek: number): WeeklyHours {
  if (dayOfWeek === 0) {
    return { day_of_week: 0, is_closed: false, morning_open: "07:30:00", morning_close: "14:30:00" };
  }
  return { day_of_week: dayOfWeek, is_closed: false, morning_open: "06:30:00", morning_close: "13:30:00" };
}

function minutesFromTime(value: string) {
  const [hours, minutes] = value.slice(0, 5).split(":").map(Number);
  return hours * 60 + minutes;
}

function getDateKeys(startDate: string, endDate: string) {
  if (!isValidDateKey(startDate) || !isValidDateKey(endDate) || endDate < startDate) {
    throw new Error("Intervallo date non valido.");
  }

  const dates: string[] = [];
  for (let date = startDate; date <= endDate; date = addDaysToDateKey(date, 1)) {
    dates.push(date);
    if (dates.length > MAX_RANGE_DAYS) throw new Error("Intervallo date troppo ampio.");
  }
  return dates;
}

export async function getBreakfastAvailability(startDate: string, endDate: string) {
  const dates = getDateKeys(startDate, endDate);
  const database = createSupabaseAdmin();

  const [weeklyResult, closuresResult, unavailableResult] = await Promise.all([
    database.from("weekly_hours").select("day_of_week,is_closed,morning_open,morning_close"),
    database.from("special_closures").select("closure_date").gte("closure_date", startDate).lte("closure_date", endDate),
    database.from("breakfast_unavailable_dates").select("unavailable_date").gte("unavailable_date", startDate).lte("unavailable_date", endDate),
  ]);

  if (weeklyResult.error) throw weeklyResult.error;
  if (closuresResult.error) throw closuresResult.error;
  if (unavailableResult.error) throw unavailableResult.error;

  const weeklyHours = (weeklyResult.data || []) as WeeklyHours[];
  const closureDates = new Set((closuresResult.data || []).map((row) => row.closure_date));
  const unavailableDates = new Set((unavailableResult.data || []).map((row) => row.unavailable_date));
  const result: Record<string, BreakfastDayAvailability> = {};
  for (const date of dates) {
    if (closureDates.has(date)) {
      result[date] = { available: false, times: [], reason: "Chiusura straordinaria" };
      continue;
    }
    if (unavailableDates.has(date)) {
      result[date] = { available: false, times: [], reason: "Colazioni non disponibili" };
      continue;
    }

    const dayOfWeek = dateKeyDayOfWeek(date);
    const schedule = weeklyHours.find((entry) => entry.day_of_week === dayOfWeek) || getDefaultWeeklyHours(dayOfWeek);
    if (schedule.is_closed || !schedule.morning_open || !schedule.morning_close) {
      result[date] = { available: false, times: [], reason: "Locale chiuso" };
      continue;
    }

    const times = TIMES.filter((time) => {
      const minutes = minutesFromTime(time);
      return minutes >= minutesFromTime(schedule.morning_open!) && minutes < minutesFromTime(schedule.morning_close!);
    });

    result[date] = times.length > 0
      ? { available: true, times, reason: null }
      : { available: false, times: [], reason: "Nessun orario colazione disponibile" };
  }

  return result;
}
