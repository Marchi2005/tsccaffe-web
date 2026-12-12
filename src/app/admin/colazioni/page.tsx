"use client";

import { useCallback, useEffect, useState } from "react";
import Fuse from 'fuse.js';
import { Scanner } from '@yudiel/react-qr-scanner';
import type { IDetectedBarcode } from '@yudiel/react-qr-scanner';
import {
  CheckCircle2,
  Package,
  Phone,
  MapPin,
  Calendar,
  Euro,
  ChefHat,
  RefreshCw,
  Printer,
  Store,
  LogOut,
  CreditCard,
  Banknote,
  Navigation,
  Wallet,
  TrendingDown,
  Search,
  X,
  Camera,
  ArrowLeft,
  Coffee,
  FileText
} from "lucide-react";
import Link from "next/link";
import clsx from "clsx";
import { format } from "date-fns";
import { it } from "date-fns/locale";
import { getColazioneOrders, updateColazioneOrderStatus } from "./actions";
import { logoutAdmin } from "../login/actions";

// 🔧 1. NUOVO TIPO ORDINATO: Niente più drink_1, peluche, ecc. Solo campi essenziali.
type Order = {
  id: string;
  created_at: string;
  full_name: string;
  phone: string;
  address?: string;
  box_type: string; // Es: "Colazione per 1", "Colazione per 5+"
  quantity: number;
  total_price: number;
  status: string;
  payment_method: string;
  delivery_type: 'domicilio' | 'ritiro';
  preferred_date?: string | null;
  preferred_time: string;
  notes: string; // Contiene Scontrino + Note Cliente
  promo_code_id?: string;
  discount_applied?: number;
};

// --- HELPER DI MAPPING STATO ---
function getVisualStatus(dbStatus: string): 'pending' | 'confirmed' | 'completed' | 'cancelled' {
  switch (dbStatus) {
    case 'pagato_online':
    case 'da_pagare_in_sede':
    case 'bozza_in_attesa': // Opzionale se li mostri
    case 'pending':
      return 'pending';
    case 'confirmed':
      return 'confirmed';
    case 'completed':
      return 'completed';
    case 'cancelled':
      return 'cancelled';
    default:
      return 'pending';
  }
}

// 🔧 2. PARSER DELLE NOTE: Spacca la colonna notes di Supabase in Scontrino e Messaggi
function parseOrderNotes(rawNotes: string | null) {
  if (!rawNotes) return { scontrino: [], customerNotes: "", scontoInfo: "" };

  // Rimuoviamo i metadati Telegram interni salvati nel campo notes senza
  // mostrarli nello scontrino o nelle note visibili in amministrazione.
  const visibleNotes = rawNotes.replace(/\n?\[\[TSC_TELEGRAM_MESSAGE_ID:\d+:[a-f0-9]{64}\]\]/g, "").trimEnd();
  // Dividiamo per le varie sezioni
  const parts = visibleNotes.split("--- NOTE CLIENTE ---");
  let scontrinoRaw = parts[0]?.replace("--- DETTAGLI SCONTRINO ---", "").trim() || "";
  const customerNotesRaw = parts[1]?.trim() || "";

  // Estraiamo la sezione sconto se presente nelle note (per sicurezza retroattiva)
  let scontoInfo = "";
  if (scontrinoRaw.includes("--- SCONTO APPLICATO ---")) {
    const scontoParts = scontrinoRaw.split("--- SCONTO APPLICATO ---");
    scontrinoRaw = scontoParts[0].trim();
    scontoInfo = scontoParts[1].trim();
  }

  const scontrinoItems = scontrinoRaw.split('\n').map(item => item.trim()).filter(item => item.length > 0);

  return {
    scontrino: scontrinoItems,
    customerNotes: customerNotesRaw !== 'Nessuna nota aggiuntiva' ? customerNotesRaw : "",
    scontoInfo // 🆕 Restituiamo anche info sullo sconto testuale
  };
}

function formatPreferredDate(date: string | null | undefined) {
  if (!date) return null;
  return new Date(`${date}T12:00:00.000Z`).toLocaleDateString('it-IT', {
    timeZone: 'Europe/Rome', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  });
}

// Calcolo Commissioni Stripe (1.5% + 0.25€)
function calculateStripeFee(amount: number) {
  return (amount * 0.015) + 0.25;
}

// Badge per lo stato visivo
function StatusBadge({ status }: { status: 'pending' | 'confirmed' | 'completed' | 'cancelled' }) {
  const styles = {
    pending: "bg-amber-100 text-amber-700 border-amber-200",
    confirmed: "bg-blue-100 text-blue-700 border-blue-200",
    completed: "bg-emerald-100 text-emerald-700 border-emerald-200",
    cancelled: "bg-slate-100 text-slate-500 border-slate-200 decoration-slice line-through",
  };

  const labels = {
    pending: "DA GESTIRE",
    confirmed: "PAGATO / IN PREP.",
    completed: "COMPLETATO",
    cancelled: "ANNULLATO",
  };

  return (
    <span className={clsx("px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider border shadow-sm", styles[status])}>
      {labels[status]}
    </span>
  );
}

// Badge Metodo Pagamento
function PaymentBadge({ method, status }: { method: string, status: string }) {
  const isPaidOnline = method === 'card' && status === 'pagato_online';
  const isCashPending = (method === 'instore' || method === 'contanti') && status === 'da_pagare_in_sede';

  if (isPaidOnline) {
    return (
      <span className="flex items-center gap-1 bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded text-[10px] font-bold uppercase whitespace-nowrap">
        <CreditCard size={10} /> Pagato Online
      </span>
    );
  }

  if (isCashPending) {
    return (
      <span className="flex items-center gap-1 bg-red-50 text-red-600 border border-red-200 px-2 py-0.5 rounded text-[10px] font-bold uppercase whitespace-nowrap animate-pulse">
        <Banknote size={10} /> DA INCASSARE
      </span>
    );
  }

  if (status === 'confirmed' && (method === 'instore' || method === 'contanti')) {
    return (
      <span className="flex items-center gap-1 bg-slate-100 text-slate-600 border border-slate-200 px-2 py-0.5 rounded text-[10px] font-bold uppercase whitespace-nowrap">
        <Banknote size={10} /> Contanti (Saldato)
      </span>
    );
  }

  return null;
}

export default function AdminDashboard() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [filteredOrders, setFilteredOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'pending' | 'completed'>('all');
  const [searchQuery, setSearchQuery] = useState("");
  const [showScanner, setShowScanner] = useState(false);
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const [stats, setStats] = useState({
    totalOrders: 0,
    pendingOrders: 0,
    grossRevenue: 0,
    stripeFees: 0,
    netRevenue: 0
  });

  const handlePrint = () => window.print();
  const handleLogout = async () => { await logoutAdmin(); };

  const calculateStats = useCallback((data: Order[]) => {
    const activeOrders = data.filter(o => getVisualStatus(o.status) !== 'cancelled');
    let gross = 0;
    let fees = 0;

    activeOrders.forEach(order => {
      gross += Number(order.total_price || 0);
      if (order.payment_method === 'card') fees += calculateStripeFee(Number(order.total_price || 0));
    });

    const pendingCount = data.filter(o => {
      const visual = getVisualStatus(o.status);
      return visual === 'pending' || visual === 'confirmed';
    }).length;

    setStats({
      totalOrders: activeOrders.length,
      pendingOrders: pendingCount,
      grossRevenue: gross,
      stripeFees: fees,
      netRevenue: gross - fees,
    });
  }, []);

  const fetchOrders = useCallback(async () => {
    setLoading(true);
    setFetchError(null);
    try {
      const result = await getColazioneOrders();
      if (!result.success) {
        setFetchError(result.message);
        return;
      }
      const orderData = result.orders as Order[];
      setOrders(orderData);
      calculateStats(orderData);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Errore imprevisto nel caricamento degli ordini.";
      console.error("Errore fetch ordini:", message);
      setFetchError(message);
    } finally {
      setLoading(false);
    }
  }, [calculateStats]);

  const updateStatus = async (id: string, newVisualStatus: 'confirmed' | 'completed' | 'cancelled') => {
    if (updatingOrderId) return;
    setUpdatingOrderId(id);
    try {
      const result = await updateColazioneOrderStatus(id, newVisualStatus);
      if (!result.success) {
        alert(result.message);
        await fetchOrders();
        return;
      }

      const updatedOrders = orders.map(o => o.id === id ? { ...o, status: result.status } : o);
      setOrders(updatedOrders);
      calculateStats(updatedOrders);
    } catch (error) {
      console.error("Errore inatteso aggiornamento ordine:", error);
      alert(error instanceof Error ? error.message : "Errore inatteso durante l’aggiornamento dell’ordine.");
      await fetchOrders();
    } finally {
      setUpdatingOrderId(null);
    }
  };

  useEffect(() => {
    fetchOrders();
    const interval = setInterval(fetchOrders, 30000);
    return () => clearInterval(interval);
  }, [fetchOrders]);

  // --- LOGICA FILTRO + RICERCA CON FUSE.JS ---
  useEffect(() => {
    let result = orders;

    if (filter === 'pending') {
      result = result.filter(o => ['pending', 'confirmed'].includes(getVisualStatus(o.status)));
    }
    if (filter === 'completed') {
      result = result.filter(o => getVisualStatus(o.status) === 'completed');
    }

    if (searchQuery.trim() !== "") {
      const fuse = new Fuse(result, {
        keys: ['full_name', 'phone', 'id', 'address'],
        threshold: 0.3,
        distance: 100,
      });
      const fuseResults = fuse.search(searchQuery);
      result = fuseResults.map(res => res.item);
    }

    setFilteredOrders(result);
  }, [orders, filter, searchQuery]);


  const handleScan = (detectedCodes: IDetectedBarcode[]) => {
    if (detectedCodes && detectedCodes.length > 0) {
      const code = detectedCodes[0].rawValue;
      if (code) {
        setSearchQuery(code);
        setShowScanner(false);
        if (navigator.vibrate) navigator.vibrate(200);
      }
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 font-sans pb-20 relative">

      {/* --- MODALE SCANNER --- */}
      {showScanner && (
        <div className="fixed inset-0 z-50 bg-black/95 flex flex-col items-center justify-center p-4">
          <button onClick={() => setShowScanner(false)} className="absolute top-6 right-6 text-white bg-white/20 p-3 rounded-full hover:bg-white/30 transition-all z-50">
            <X size={32} />
          </button>

          <h2 className="text-white font-bold text-xl mb-6 animate-pulse text-center">Inquadra il QR Code</h2>

          <div className="w-full max-w-sm aspect-square border-4 border-emerald-500 rounded-3xl overflow-hidden shadow-2xl relative bg-black">
            <Scanner
              onScan={handleScan}
              formats={['qr_code']}
              components={{ onOff: false, torch: true }}
              styles={{
                container: { width: '100%', height: '100%' },
                video: { width: '100%', height: '100%', objectFit: 'cover' }
              }}
            />
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <div className="w-48 h-48 border-2 border-white/50 rounded-lg relative">
                <div className="absolute top-0 left-0 w-6 h-6 border-t-4 border-l-4 border-emerald-500 -mt-1 -ml-1"></div>
                <div className="absolute top-0 right-0 w-6 h-6 border-t-4 border-r-4 border-emerald-500 -mt-1 -mr-1"></div>
                <div className="absolute bottom-0 left-0 w-6 h-6 border-b-4 border-l-4 border-emerald-500 -mb-1 -ml-1"></div>
                <div className="absolute bottom-0 right-0 w-6 h-6 border-b-4 border-r-4 border-emerald-500 -mb-1 -mr-1"></div>
              </div>
            </div>
          </div>
          <p className="text-slate-400 mt-6 text-sm text-center max-w-xs">
            Centra il QR Code nel riquadro.
          </p>
        </div>
      )}

      <div className="print:hidden">
        <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">

          {/* HEADER & CONTROLS */}
          <div className="flex flex-col gap-6 mb-8">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-8">

              <div className="flex items-center gap-4">
                <Link href="/admin" className="p-2 bg-white rounded-full border border-slate-200 hover:bg-slate-100 transition">
                  <ArrowLeft size={20} className="text-slate-600" />
                </Link>
                <div>
                  <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight leading-none">
                    Dashboard Ordini
                  </h1>
                  <p className="text-amber-700 text-sm font-bold mt-1">
                    Gestione Prenotazioni Colazione ☕
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:flex gap-2">
                <button onClick={handleLogout} className="flex justify-center items-center gap-2 px-4 py-3 bg-white text-slate-700 border border-slate-200 rounded-xl hover:bg-red-50 hover:text-red-600 hover:border-red-200 font-bold shadow-sm text-sm transition-colors">
                  <LogOut size={16} /> <span className="hidden sm:inline">Esci</span>
                </button>
                <button onClick={handlePrint} className="flex justify-center items-center gap-2 px-4 py-3 bg-slate-900 text-white border border-slate-900 rounded-xl hover:bg-slate-800 font-bold shadow-sm text-sm">
                  <Printer size={16} /> Stampa
                </button>
                <button onClick={fetchOrders} className="col-span-2 sm:col-span-1 flex justify-center items-center gap-2 px-4 py-3 bg-blue-600 text-white border border-blue-600 rounded-xl hover:bg-blue-700 font-bold shadow-sm text-sm active:scale-95 transition-transform">
                  <RefreshCw size={16} className={clsx(loading && "animate-spin")} /> Aggiorna
                </button>
              </div>

            </div>

            {/* STATISTICHE CARDS */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              <div className="bg-white p-4 rounded-xl border border-slate-100 shadow-sm flex items-center gap-4">
                <div className="p-3 bg-blue-50 text-blue-600 rounded-lg"><Package size={24} /></div>
                <div>
                  <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Ordini Attivi</p>
                  <p className="text-2xl font-black text-slate-900">{stats.totalOrders}</p>
                </div>
              </div>

              <div className="bg-white p-4 rounded-xl border border-slate-100 shadow-sm flex items-center gap-4">
                <div className="p-3 bg-amber-50 text-amber-600 rounded-lg"><ChefHat size={24} /></div>
                <div>
                  <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Da Preparare</p>
                  <p className="text-2xl font-black text-slate-900">{stats.pendingOrders}</p>
                </div>
              </div>

              <div className="bg-white p-4 rounded-xl border border-slate-100 shadow-sm flex flex-col justify-center gap-1">
                <div className="flex items-center gap-2 mb-1">
                  <Euro size={16} className="text-slate-400" />
                  <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Totale Lordo</span>
                </div>
                <p className="text-xl font-bold text-slate-500 line-through decoration-slate-300 decoration-2">
                  €{stats.grossRevenue.toFixed(2)}
                </p>
                <div className="flex items-center gap-1 text-[10px] font-bold text-red-500 bg-red-50 px-2 py-0.5 rounded w-fit">
                  <TrendingDown size={10} /> -€{stats.stripeFees.toFixed(2)} Stripe
                </div>
              </div>

              <div className="bg-white p-4 rounded-xl border border-emerald-100 shadow-sm flex items-center gap-4 bg-gradient-to-br from-white to-emerald-50">
                <div className="p-3 bg-emerald-100 text-emerald-600 rounded-lg shadow-sm border border-emerald-200">
                  <Wallet size={24} />
                </div>
                <div>
                  <p className="text-[10px] text-emerald-600 font-bold uppercase tracking-wider">Netto Reale</p>
                  <p className="text-2xl font-black text-emerald-700">€{stats.netRevenue.toFixed(2)}</p>
                </div>
              </div>
            </div>

            {/* --- BARRA DI RICERCA E FILTRI --- */}
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1 flex gap-2">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={20} />
                  <input
                    type="text"
                    placeholder="Cerca cliente, ID o spara QR..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-10 pr-10 py-3 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-transparent font-medium"
                  />
                  {searchQuery && (
                    <button onClick={() => setSearchQuery("")} className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-red-500"><X size={18} /></button>
                  )}
                </div>
                <button onClick={() => setShowScanner(true)} className="px-4 bg-slate-900 text-white rounded-xl hover:bg-slate-800 transition-colors shadow-sm flex items-center justify-center">
                  <Camera size={20} />
                </button>
              </div>

              <div className="flex p-1 bg-white rounded-xl border border-slate-200 w-full sm:w-fit overflow-x-auto shrink-0">
                {(['all', 'pending', 'completed'] as const).map((f) => (
                  <button key={f} onClick={() => setFilter(f)} className={clsx("flex-1 sm:flex-none px-6 py-2 rounded-lg text-xs font-bold transition-all uppercase tracking-wide whitespace-nowrap", filter === f ? "bg-slate-900 text-white shadow-md" : "text-slate-500 hover:text-slate-900")}>
                    {f === 'all' ? 'Tutti' : (f === 'pending' ? 'Da Fare' : 'Completati')}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* LISTA ORDINI */}
          {fetchError && <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-700">{fetchError}</div>}
          <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-6">
            {filteredOrders.length === 0 ? (
              <div className="col-span-full py-12 text-center text-slate-400">
                <Search size={48} className="mx-auto mb-4 opacity-20" />
                <p className="font-medium">Nessun ordine trovato.</p>
                <p className="text-sm">Prova con un altro nome o scansiona il QR.</p>
              </div>
            ) : (
              filteredOrders.map((order) => {
                // 🔧 Elaborazione Note Intelligente
                const { scontrino, customerNotes } = parseOrderNotes(order.notes);

                const visualStatus = getVisualStatus(order.status);
                const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(order.address || "")}`;
                const showIncassaButton = order.status === 'da_pagare_in_sede' && visualStatus !== 'cancelled';

                return (
                  <div key={order.id} className={clsx("bg-white rounded-2xl border shadow-sm relative overflow-hidden flex flex-col transition-all hover:shadow-md", visualStatus === 'cancelled' ? "border-slate-100 opacity-60" : "border-slate-200", searchQuery && (order.id.includes(searchQuery) || order.full_name.toLowerCase().includes(searchQuery.toLowerCase())) ? "ring-2 ring-blue-500 ring-offset-2" : "")}>

                    <div className={clsx("absolute left-0 top-0 bottom-0 w-1.5", visualStatus === 'pending' ? "bg-amber-400" : (visualStatus === 'confirmed' ? "bg-blue-500" : (visualStatus === 'completed' ? "bg-emerald-500" : "bg-slate-300")))} />

                    {/* INTESTAZIONE CARD */}
                    <div className="p-4 flex justify-between items-start pl-5 border-b border-slate-50">
                      <div className="flex-1 mr-2">
                        <div className="flex items-center gap-2 mb-2 flex-wrap">
                          <StatusBadge status={visualStatus} />
                          <PaymentBadge method={order.payment_method} status={order.status} />
                        </div>
                        <h3 className="font-bold text-lg text-slate-900 leading-tight break-words">
                          {order.full_name}
                        </h3>
                        <div className="flex items-center gap-2 text-xs text-slate-500 font-medium mt-1">
                          <Calendar size={12} />
                          {order.created_at ? format(new Date(order.created_at), "d MMM, HH:mm", { locale: it }) : "N/D"}
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="font-black text-xl text-slate-900">€{order.total_price.toFixed(2)}</p>
                        {/* 🆕 BADGE SCONTO NELLA CARD */}
                        {order.discount_applied && order.discount_applied > 0 && (
                          <div className="flex items-center justify-end gap-1 text-[10px] font-bold text-rose-600 bg-rose-50 px-1.5 py-0.5 rounded mt-1">
                            <TrendingDown size={10} /> -€{order.discount_applied.toFixed(2)}
                          </div>
                        )}

                        {order.payment_method === 'card' && visualStatus !== 'cancelled' && (
                          <p className="text-[9px] text-red-400 font-medium mt-0.5">-€{calculateStripeFee(order.total_price).toFixed(2)} fee</p>
                        )}
                      </div>
                    </div>

                    {/* LOGISTICA */}
                    <div className="px-4 py-3 grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm pl-5 bg-slate-50/50">
                      <div className="bg-white p-2 rounded-lg border border-slate-100 shadow-sm flex items-center gap-3">
                        <div className="bg-slate-100 p-1.5 rounded-full text-slate-500"><Phone size={14} /></div>
                        <a href={`tel:${order.phone}`} className="font-bold text-slate-700 hover:text-blue-600 truncate">
                          {order.phone}
                        </a>
                      </div>
                      <div className={clsx("bg-white p-2 rounded-lg border border-slate-100 shadow-sm flex items-center gap-3 relative group", order.delivery_type === 'domicilio' && "hover:border-blue-300 transition-colors")}>
                        <div className={clsx("p-1.5 rounded-full shrink-0", order.delivery_type === 'domicilio' ? "bg-red-100 text-red-600" : "bg-orange-100 text-orange-600")}>
                          {order.delivery_type === 'domicilio' ? <MapPin size={14} /> : <Store size={14} />}
                        </div>
                        <div className="overflow-hidden flex-1">
                          {order.preferred_date && <span className="block text-[10px] font-bold text-amber-800 capitalize">{formatPreferredDate(order.preferred_date)}</span>}
                          <span className="block font-bold text-slate-900 capitalize text-xs">{order.preferred_time}</span>
                          {order.address && order.address !== "RITIRO IN SEDE" && (
                            <div className="flex justify-between items-center gap-2">
                              <p className="text-[10px] text-slate-500 truncate leading-tight mt-0.5 w-full" title={order.address}>{order.address}</p>
                              {order.delivery_type === 'domicilio' && (
                                <a href={mapsUrl} target="_blank" rel="noopener noreferrer" className="ml-auto bg-blue-50 text-blue-600 hover:bg-blue-600 hover:text-white border border-blue-200 p-1 rounded transition-all shrink-0" title="Apri Mappa"><Navigation size={12} /></a>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* 🔧 CONTENUTO BOX (Nuova Visualizzazione da Scontrino) */}
                    <div className="px-5 py-4 flex-grow">
                      <div className="flex items-center justify-between mb-3 border-b border-slate-100 pb-2">
                        <div className="flex items-center gap-2">
                          <Coffee size={16} className="text-amber-800" />
                          <span className="text-sm font-black text-slate-800 uppercase tracking-wide">
                            {order.box_type || "Colazione"}
                          </span>
                        </div>
                      </div>

                      {/* Rendering dinamico dello scontrino */}
                      <ul className="space-y-2 mb-4 text-sm text-slate-700 font-medium">
                        {scontrino.length > 0 ? (
                          scontrino.map((item, i) => (
                            <li key={i} className="flex gap-2 leading-snug">
                              <span className="text-slate-400">•</span> {item}
                            </li>
                          ))
                        ) : (
                          <li className="italic text-slate-400 text-xs">Nessun dettaglio disponibile</li>
                        )}
                      </ul>

                      {/* Note del Cliente (se presenti) */}
                      {customerNotes && (
                        <div className="bg-amber-50 p-3 rounded-xl border border-amber-100 mt-4 shadow-sm relative overflow-hidden">
                          <div className="absolute top-0 left-0 w-1 h-full bg-amber-400" />
                          <h4 className="text-[10px] font-black text-amber-900 uppercase flex items-center gap-1.5 mb-1 tracking-wider"><FileText size={12} /> Note Cliente</h4>
                          <p className="text-xs text-amber-800/90 leading-relaxed font-medium">{customerNotes}</p>
                        </div>
                      )}
                    </div>

                    {/* AZIONI */}
                    <div className="p-3 bg-slate-50 border-t border-slate-100 grid grid-cols-2 gap-3 pl-5">
                      {visualStatus !== 'completed' && visualStatus !== 'cancelled' ? (
                        <>
                          <button disabled={updatingOrderId === order.id} onClick={() => updateStatus(order.id, 'cancelled')} className="flex justify-center items-center gap-2 py-3 rounded-xl text-xs font-bold text-slate-500 hover:bg-white hover:text-red-600 hover:shadow-sm border border-transparent hover:border-slate-200 transition-all disabled:opacity-50">
                            ANNULLA
                          </button>

                          {showIncassaButton ? (
                            <button
                              disabled={updatingOrderId === order.id}
                              onClick={() => updateStatus(order.id, 'confirmed')}
                              className="flex justify-center items-center gap-2 py-3 rounded-xl text-xs font-bold text-white shadow-sm transition-all active:scale-95 bg-emerald-600 hover:bg-emerald-700 animate-pulse disabled:opacity-50"
                            >
                              <Banknote size={16} /> INCASSA ORA
                            </button>
                          ) : (
                            <button
                              disabled={updatingOrderId === order.id}
                              onClick={() => updateStatus(order.id, visualStatus === 'pending' ? 'confirmed' : 'completed')}
                              className={clsx("flex justify-center items-center gap-2 py-3 rounded-xl text-xs font-bold text-white shadow-sm transition-all active:scale-95 disabled:opacity-50", visualStatus === 'pending' ? "bg-slate-900 hover:bg-slate-800" : "bg-emerald-600 hover:bg-emerald-700")}
                            >
                              {visualStatus === 'pending' ? 'PREPARA' : 'COMPLETA'} <CheckCircle2 size={16} />
                            </button>
                          )}
                        </>
                      ) : (
                        <div className="col-span-2 text-center py-2 text-xs font-bold text-slate-400 uppercase tracking-widest flex items-center justify-center gap-2">
                          {visualStatus === 'cancelled' ? <><LogOut size={14} /> Ordine Annullato</> : <><CheckCircle2 size={14} /> Ordine Archiviato</>}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </main>
      </div>

      {/* --- 🔧 SEZIONE STAMPA AGGIORNATA --- */}
      <div className="hidden print:block p-8 bg-white text-black">
        <div className="flex justify-between items-end mb-8 border-b-2 border-black pb-4">
          <div>
            <h1 className="text-3xl font-bold uppercase tracking-widest">Lista Produzione Colazioni</h1>
            <p className="text-sm mt-1">Ordini da completare: {orders.filter(o => getVisualStatus(o.status) === 'pending' || getVisualStatus(o.status) === 'confirmed').length}</p>
          </div>
          <div className="text-right text-xs">
            Stampato il: <span suppressHydrationWarning>{new Date().toLocaleString('it-IT')}</span>
          </div>
        </div>
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b-2 border-black text-xs uppercase">
              <th className="py-2 w-16">Ora</th>
              <th className="py-2 w-1/4">Cliente</th>
              <th className="py-2">Ordine & Dettagli</th>
              <th className="py-2 w-1/4 text-right">Logistica / Note</th>
            </tr>
          </thead>
          <tbody className="text-sm">
            {orders
              .filter(o => getVisualStatus(o.status) === 'pending' || getVisualStatus(o.status) === 'confirmed')
              .map((order) => {
                const { scontrino, customerNotes } = parseOrderNotes(order.notes);

                return (
                  <tr key={order.id} className="border-b border-gray-300">
                    <td className="py-3 align-top">
                      {order.preferred_date && <span className="block text-xs font-bold capitalize">{formatPreferredDate(order.preferred_date)}</span>}
                      <span className="font-bold text-lg">{order.preferred_time}</span>
                    </td>
                    <td className="py-3 align-top pr-4">
                      <div className="font-bold text-base">{order.full_name}</div>
                      <div className="text-xs mt-1 text-gray-600">{order.phone}</div>
                    </td>
                    <td className="py-3 align-top">
                      <div className="font-bold mb-1 uppercase text-xs border border-black inline-block px-1 rounded">{order.box_type || "Colazione"}</div>
                      <ul className="text-sm leading-snug space-y-1 mt-2 list-disc pl-4">
                        {scontrino.map((item, i) => <li key={i} className="font-medium">{item}</li>)}
                      </ul>
                    </td>
                    <td className="py-3 align-top text-right font-bold text-xs space-y-2">
                      <div className="uppercase">[{order.delivery_type}]</div>
                      {order.delivery_type === 'domicilio' && <div className="font-normal">{order.address}</div>}
                      {customerNotes && (
                        <div className="mt-2 text-left border-l-2 border-black pl-2 pt-1 pb-1 font-normal italic">
                          <strong className="block not-italic text-[10px] uppercase">Note Cliente:</strong>
                          {customerNotes}
                        </div>
                      )}
                    </td>
                  </tr>
                )
              })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
