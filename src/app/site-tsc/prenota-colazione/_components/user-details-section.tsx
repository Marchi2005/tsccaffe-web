"use client";

import { useEffect, useRef, useState } from "react";
import { Calendar, Bike, Store, Info, AlertTriangle, LoaderCircle, MapPin, Truck } from "lucide-react";
import clsx from "clsx";

interface UserDetailsSectionProps {
  isTomorrow: boolean;
  setIsTomorrow: (val: boolean) => void;
  availableTimes: string[];
  time: string;
  setTime: (val: string) => void;
  delivery: string;
  setDelivery: (val: string) => void;
  address: string;
  setAddress: (val: string) => void;
  addressError: string | null;
  setAddressError: (val: string | null) => void;
  deliveryFee: number;
  setDeliveryFee: (val: number) => void;
  deliveryQuoteToken: string;
  setDeliveryQuoteToken: (val: string) => void;
}

export default function UserDetailsSection({
  isTomorrow, setIsTomorrow, availableTimes, time, setTime,
  delivery, setDelivery, address, setAddress, addressError, setAddressError,
  deliveryFee, setDeliveryFee, deliveryQuoteToken, setDeliveryQuoteToken,
}: UserDetailsSectionProps) {
  const [suggestions, setSuggestions] = useState<{ label: string; token: string }[]>([]);
  const [isSearchingAddress, setIsSearchingAddress] = useState(false);
  const [isQuotingDelivery, setIsQuotingDelivery] = useState(false);
  const [deliveryRouteSummary, setDeliveryRouteSummary] = useState("");
  const [hasSelectedAddress, setHasSelectedAddress] = useState(false);
  const quoteRequestId = useRef(0);

  useEffect(() => {
    if (delivery !== "domicilio" || address.trim().length < 3 || hasSelectedAddress || deliveryQuoteToken) {
      setSuggestions([]);
      setIsSearchingAddress(false);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setIsSearchingAddress(true);
      try {
        const response = await fetch(`/api/delivery?q=${encodeURIComponent(address.trim())}`, { signal: controller.signal });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Ricerca indirizzi non disponibile.");
        setSuggestions(Array.isArray(data.suggestions) ? data.suggestions : []);
        setAddressError(null);
      } catch (error) {
        if (!controller.signal.aborted) {
          setSuggestions([]);
          setAddressError(error instanceof Error ? error.message : "Ricerca indirizzi non disponibile.");
        }
      } finally {
        if (!controller.signal.aborted) setIsSearchingAddress(false);
      }
    }, 350);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [address, delivery, deliveryQuoteToken, hasSelectedAddress, setAddressError]);

  const invalidateAddressQuote = () => {
    quoteRequestId.current += 1;
    setDeliveryRouteSummary("");
    setDeliveryQuoteToken("");
    setDeliveryFee(0);
    setAddressError(null);
  };

  const selectAddress = async (suggestion: { label: string; token: string }) => {
    const requestId = ++quoteRequestId.current;
    setAddress(suggestion.label);
    setHasSelectedAddress(true);
    setSuggestions([]);
    setIsQuotingDelivery(true);
    setAddressError(null);
    try {
      const response = await fetch("/api/delivery", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ suggestionToken: suggestion.token }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Non riesco a calcolare la spedizione. Riprova o scegli il ritiro.");
      if (requestId !== quoteRequestId.current) return;
      setDeliveryRouteSummary(`${data.vehicle} · ${data.distance}`);
      setDeliveryFee(data.fee);
      setDeliveryQuoteToken(data.quoteToken);
      setAddress(data.address);
    } catch (error) {
      if (requestId !== quoteRequestId.current) return;
      invalidateAddressQuote();
      setAddressError(error instanceof Error ? error.message : "Non riesco a calcolare la spedizione. Riprova o scegli il ritiro.");
    } finally {
      if (requestId === quoteRequestId.current) setIsQuotingDelivery(false);
    }
  };

  return (
    <section>
      <h3 className="text-sm font-bold text-slate-900 mb-3 flex items-center gap-2">
        <span className="w-5 h-5 rounded-full bg-amber-900 text-white text-[10px] flex items-center justify-center font-bold">6</span>
        I tuoi Dati
      </h3>
      <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-200 space-y-4 w-full">

        {/* 🕒 TOGGLE OGGI / DOMANI */}
        <div className={clsx("p-3 rounded-xl border transition-colors mb-2", isTomorrow ? "bg-orange-50 border-orange-100" : "bg-slate-50 border-slate-100")}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-white rounded-lg shadow-sm">
                <Calendar className={clsx("w-4 h-4", isTomorrow ? "text-orange-600" : "text-slate-400")} />
              </div>
              <div>
                <p className="text-[11px] font-bold text-slate-900 uppercase tracking-tight">{isTomorrow ? "Per Domani" : "Per Oggi"}</p>
                <p className="text-[10px] text-slate-500 font-medium">{isTomorrow ? "Prenota per domani mattina" : "Ordina per questa mattina"}</p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => { setIsTomorrow(!isTomorrow); setTime(""); }}
              className={clsx("relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none", isTomorrow ? "bg-orange-600" : "bg-slate-200")}
            >
              <span className={clsx("inline-block h-4 w-4 transform rounded-full bg-white transition-transform shadow-sm", isTomorrow ? "translate-x-6" : "translate-x-1")} />
            </button>
          </div>
        </div>

        {/* SELETTORE DOMICILIO/RITIRO */}
        <div className="grid grid-cols-1 min-[400px]:grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl w-full">
          <button type="button" onClick={() => setDelivery('domicilio')} className={clsx("py-2.5 rounded-lg text-[11px] font-bold flex items-center justify-center gap-2 transition-all w-full", delivery === 'domicilio' ? "bg-white shadow-sm text-amber-900" : "text-slate-500")}><Bike size={14} /> Domicilio</button>
          <button type="button" onClick={() => { setDelivery('ritiro'); setAddress(""); setHasSelectedAddress(false); setSuggestions([]); invalidateAddressQuote(); }} className={clsx("py-2.5 rounded-lg text-[11px] font-bold flex items-center justify-center gap-2 transition-all w-full", delivery === 'ritiro' ? "bg-white shadow-sm text-amber-900" : "text-slate-500")}><Store size={14} /> Ritiro</button>
        </div>
        <input type="hidden" name="deliveryType" value={delivery} />

        {/* SELETTORE ORARIO */}
        <div className="w-full">
          <label className="text-[10px] font-bold text-slate-500 ml-1 mb-1.5 block uppercase tracking-wider">Orario Desiderato</label>

          {availableTimes.length === 0 && !isTomorrow && (
            <div className="mb-4 p-3 bg-amber-100 border border-amber-200 rounded-xl flex items-start gap-2 animate-fade-in">
              <Info size={16} className="text-amber-900 shrink-0 mt-0.5" />
              <p className="text-[10px] text-amber-900 leading-tight">
                <b>Nota:</b> Per garantire la freschezza, richiediamo 45 min di preavviso. Le consegne per oggi sono quasi terminate o l&apos;orario minimo è oltre le 11:00.
              </p>
            </div>
          )}

          <div className="grid grid-cols-2 min-[380px]:grid-cols-3 sm:grid-cols-4 gap-2 w-full">
            {availableTimes.map(t => (
              <button key={t} type="button" onClick={() => setTime(t)} className={clsx("px-2 py-2.5 rounded-xl border text-xs sm:text-sm font-bold transition-colors w-full", time === t ? "bg-amber-900 text-white border-amber-900 shadow-md" : "bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100")}>{t}</button>
            ))}
          </div>
          <input type="hidden" name="preferredTime" value={time} />
          <input type="hidden" name="isTomorrow" value={isTomorrow ? "si" : "no"} />
        </div>

        {/* INPUT TESTUALI */}
        <div className="space-y-3 w-full">
          <input type="text" name="fullName" placeholder="Nome e Cognome" className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 text-sm focus:bg-white outline-none focus:border-amber-300 transition-colors" required />
          <input type="tel" name="phone" placeholder="Telefono" className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 text-sm focus:bg-white outline-none focus:border-amber-300 transition-colors" required />
          {delivery === 'domicilio' ? (
            <div className="space-y-2">
              <div className="relative">
                <input
                  type="text"
                  name="address"
                  value={address}
                  placeholder="Cerca via e numero civico"
                  autoComplete="street-address"
                  className={clsx("w-full px-4 py-3 rounded-xl border bg-amber-50/50 text-sm focus:bg-white outline-none transition-colors", addressError ? "border-red-500 text-red-600" : "border-amber-200 focus:border-amber-400")}
                  required
                  onChange={(e) => { setHasSelectedAddress(false); setAddress(e.target.value); invalidateAddressQuote(); }}
                />
                {isSearchingAddress && <LoaderCircle className="absolute right-3 top-3.5 h-4 w-4 animate-spin text-amber-800" />}
                {suggestions.length > 0 && (
                  <div className="absolute z-30 mt-1 max-h-56 w-full overflow-y-auto rounded-xl border border-amber-100 bg-white p-1 shadow-xl">
                    {suggestions.map((suggestion) => (
                      <button key={suggestion.token} type="button" onClick={() => void selectAddress(suggestion)} className="flex w-full items-start gap-2 rounded-lg px-3 py-2.5 text-left text-xs text-slate-700 hover:bg-amber-50">
                        <MapPin size={14} className="mt-0.5 shrink-0 text-amber-800" /> <span>{suggestion.label}</span>
                      </button>
                    ))}
                    <p className="px-3 py-1.5 text-[9px] text-slate-400">© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="underline">OpenStreetMap contributors</a></p>
                  </div>
                )}
              </div>
              <input type="hidden" name="deliveryQuoteToken" value={deliveryQuoteToken} />
              {isQuotingDelivery && <p className="flex items-center gap-2 text-xs font-medium text-amber-900"><LoaderCircle size={14} className="animate-spin" /> Calcolo percorso e costo di consegna…</p>}
              {deliveryQuoteToken && !addressError && <p className="flex items-center gap-2 rounded-lg border border-emerald-100 bg-emerald-50 p-2.5 text-xs font-semibold text-emerald-900"><Truck size={14} /> Consegna {deliveryFee.toLocaleString("it-IT", { style: "currency", currency: "EUR" })} · {deliveryRouteSummary}</p>}
              {address.length >= 3 && !deliveryQuoteToken && !isSearchingAddress && !isQuotingDelivery && suggestions.length === 0 && !addressError && <p className="text-[10px] text-slate-500">Se non trovi l’indirizzo, prova a inserire via, numero civico e comune. La zona si verifica appena selezioni un risultato.</p>}
              {addressError && <div className="flex items-center gap-2 text-[10px] font-bold text-red-600 bg-red-50 p-2.5 rounded-lg border border-red-100"><AlertTriangle size={14} /> {addressError}</div>}
            </div>
          ) : <input type="hidden" name="address" value="RITIRO IN SEDE" />}
        </div>
      </div>
    </section>
  );
}