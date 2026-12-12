"use client";

import clsx from "clsx";
import { ChevronLeft, ChevronRight } from "lucide-react";

export type CalendarDayAvailability = {
  available: boolean;
  reason: string | null;
};

interface CalendarProps {
  selectedDate: string;
  setSelectedDate: (date: string) => void;
  currentMonth: string;
  setCurrentMonth: (month: string) => void;
  today: string;
  availability: Record<string, CalendarDayAvailability>;
  isLoading: boolean;
}

const WEEKDAYS = ["Lun", "Mar", "Mer", "Gio", "Ven", "Sab", "Dom"];

function dateKey(year: number, monthIndex: number, day: number) {
  return `${year}-${String(monthIndex + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function monthLabel(value: string) {
  const [year, month] = value.split("-").map(Number);
  return new Date(year, month - 1, 1).toLocaleDateString("it-IT", { month: "long", year: "numeric" });
}

export default function CalendarPicker({
  selectedDate, setSelectedDate, currentMonth, setCurrentMonth, today, availability, isLoading,
}: CalendarProps) {
  const [year, month] = currentMonth.split("-").map(Number);
  const monthIndex = month - 1;
  const daysInMonth = new Date(year, month, 0).getDate();
  const firstDayOffset = (new Date(year, monthIndex, 1).getDay() + 6) % 7;
  const currentMonthKey = today.slice(0, 7);

  const moveMonth = (delta: number) => {
    const nextMonth = new Date(year, monthIndex + delta, 1);
    setCurrentMonth(`${nextMonth.getFullYear()}-${String(nextMonth.getMonth() + 1).padStart(2, "0")}`);
  };

  return (
    <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-sm">
      <div className="flex justify-between items-center mb-3">
        <button
          type="button"
          aria-label="Mese precedente"
          disabled={currentMonth <= currentMonthKey}
          onClick={() => moveMonth(-1)}
          className="p-2 rounded-lg hover:bg-slate-100 text-slate-500 disabled:opacity-30 disabled:hover:bg-transparent"
        >
          <ChevronLeft size={18} />
        </button>
        <h3 className="font-bold text-sm capitalize">{monthLabel(currentMonth)}</h3>
        <button
          type="button"
          aria-label="Mese successivo"
          onClick={() => moveMonth(1)}
          className="p-2 rounded-lg hover:bg-slate-100 text-slate-500"
        >
          <ChevronRight size={18} />
        </button>
      </div>

      <div className="grid grid-cols-7 gap-1 mb-2">
        {WEEKDAYS.map((day) => (
          <span key={day} className="text-center text-[10px] sm:text-xs font-bold text-slate-500 py-1">{day}</span>
        ))}

        {Array.from({ length: firstDayOffset }, (_, index) => <div key={`empty-${index}`} aria-hidden="true" />)}
        {Array.from({ length: daysInMonth }, (_, index) => {
          const day = index + 1;
          const key = dateKey(year, monthIndex, day);
          const dayInfo = availability[key];
          const isPast = key < today;
          const isAvailable = !isPast && dayInfo?.available === true;
          const isSelected = selectedDate === key;
          const isToday = today === key;
          const disabled = isPast || !dayInfo || !dayInfo.available;

          return (
            <button
              key={key}
              type="button"
              disabled={disabled}
              aria-pressed={isSelected}
              aria-label={`${day} ${monthLabel(currentMonth)}${isAvailable ? ", prenotabile" : dayInfo?.reason ? `, ${dayInfo.reason}` : ", disponibilità in caricamento"}`}
              title={isAvailable ? "Giorno prenotabile" : dayInfo?.reason || (isPast ? "Data passata" : "Disponibilità in caricamento")}
              onClick={() => setSelectedDate(key)}
              className={clsx(
                "relative min-h-10 rounded-lg border text-center text-sm transition-colors disabled:cursor-not-allowed",
                isSelected ? "bg-amber-900 text-white border-amber-900 shadow-md" :
                  isAvailable ? "bg-emerald-50 text-emerald-900 border-emerald-100 hover:bg-emerald-100" :
                    "bg-slate-50 text-slate-300 border-transparent",
                isToday && !isSelected && isAvailable && "ring-1 ring-amber-400",
                isToday && !isAvailable && "text-slate-400",
                isLoading && !dayInfo && "animate-pulse",
              )}
            >
              {day}
              {isAvailable && <span className={clsx("absolute bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full", isSelected ? "bg-amber-200" : "bg-emerald-500")} />}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[10px] text-slate-500 mt-3">
        <span className="inline-flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-emerald-500" /> Prenotabile</span>
        <span className="inline-flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-slate-300" /> Non disponibile</span>
        {isLoading && <span className="text-amber-800">Aggiornamento date…</span>}
      </div>
    </div>
  );
}
