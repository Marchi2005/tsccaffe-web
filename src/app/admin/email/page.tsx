"use client";

import { useState, useEffect } from "react";
import { 
  Send, Lock, User, Mail, FileText, CheckCircle, AlertCircle, 
  Loader2, Briefcase, Headphones, History, RefreshCw, 
  ArrowLeft, Sparkles 
} from "lucide-react";
import { createClient } from '@supabase/supabase-js';
import clsx from "clsx";
import Link from "next/link";
import Image from "next/image";
import localFont from 'next/font/local';

// --- CONFIGURAZIONE FONT LUNA ---
const lunaFont = localFont({
    src: [
        {
            path: '../../../fonts/mending.regular.otf', // Percorso relativo alla cartella src/fonts
            weight: '400',
            style: 'normal',
        },
    ],
    variable: '--font-luna',
});

// Definiamo il tipo per il Log
type EmailLog = {
  id: number;
  created_at: string;
  recipient: string;
  subject: string;
  sender_type: string;
  status: string;
};

export default function ScriviEmail() {
  const [activeTab, setActiveTab] = useState<'write' | 'history'>('write');
  
  // Stati per l'invio
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<{ type: 'success' | 'error' | null, msg: string }>({ type: null, msg: '' });
  const [senderType, setSenderType] = useState('info'); // 'info' | 'supporto' | 'luna'
  const [customerName, setCustomerName] = useState('');

  // Stati per lo storico
  const [logs, setLogs] = useState<EmailLog[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);

  // Inizializza Supabase Client
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );

  // --- LOGICA COLORI E TEMA ---
  const isLuna = senderType === 'luna';

  // Helper per classi dinamiche in base al sender
  const getThemeClasses = () => {
    if (senderType === 'luna') return {
      bgApp: "bg-[#FAF8F5] text-slate-800",
      bgCard: "bg-white/90 border-[#E8E1D9] text-slate-800 shadow-[#7A0018]/5",
      accentText: "text-[#7A0018]",
      inputBg: "bg-[#FAF8F5] border-[#E8E1D9] text-slate-900 placeholder:text-slate-400",
      ringFocus: "focus:ring-[#7A0018]/20 focus:border-[#7A0018]",
      btnPrimary: "bg-[#7A0018] text-white hover:bg-[#5C0012] shadow-lg shadow-[#7A0018]/15",
      iconColor: "text-[#7A0018]"
    };
    if (senderType === 'supporto') return {
      bgApp: "bg-slate-50",
      bgCard: "bg-white/80 border-slate-100 text-slate-900",
      accentText: "text-[#06b6d4]",
      inputBg: "bg-slate-50 border-slate-200 text-slate-900",
      ringFocus: "focus:ring-[#06b6d4]/50 focus:border-[#06b6d4]",
      btnPrimary: "bg-[#06b6d4] text-white hover:bg-cyan-600",
      iconColor: "text-[#06b6d4]"
    };
    // Default (Info/Admin)
    return {
      bgApp: "bg-slate-50",
      bgCard: "bg-white/80 border-slate-100 text-slate-900",
      accentText: "text-slate-900",
      inputBg: "bg-slate-50 border-slate-200 text-slate-900",
      ringFocus: "focus:ring-slate-900/50 focus:border-slate-900",
      btnPrimary: "bg-slate-900 text-white hover:bg-slate-800",
      iconColor: "text-slate-900"
    };
  };

  const theme = getThemeClasses();

  // Funzione per inviare
  const handleSubmit = async (e: any) => {
    e.preventDefault();
    setLoading(true);
    setStatus({ type: null, msg: '' });

    const formData = {
      to: e.target.to.value,
      subject: e.target.subject.value,
      message: e.target.message.value,
      name: customerName.trim(),
      senderType: senderType,
    };

    try {
      const res = await fetch('/api/invia-email', {
        method: 'POST',
        body: JSON.stringify(formData),
      });

      if (res.ok) {
        setStatus({ type: 'success', msg: 'Email inviata e salvata!' });
        e.target.reset(); 
        setCustomerName('');
        fetchLogs(); 
      } else {
        setStatus({ type: 'error', msg: 'Errore durante l\'invio.' });
      }
    } catch (err) {
      setStatus({ type: 'error', msg: 'Errore di connessione.' });
    }
    setLoading(false);
  };

  const fetchLogs = async () => {
    setLoadingLogs(true);
    const { data, error } = await supabase
      .from('email_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(20);

    if (!error && data) {
      setLogs(data);
    }
    setLoadingLogs(false);
  };

  useEffect(() => {
    if (activeTab === 'history') fetchLogs();
  }, [activeTab]);

  const messagePlaceholder = 'Gentile ' + (customerName.trim() || 'Cliente') + ',\n\n[...scrivi qui...]\n\nUn cordiale saluto,\n' + (senderType === 'luna' ? 'Luna Events Team' : 'Il Team TSC');

  return (
    <div className={clsx("min-h-screen flex flex-col items-center justify-center p-4 font-sans relative transition-colors duration-700", theme.bgApp, lunaFont.variable)}>
      
      {/* Sfondo Decorativo Dinamico */}
      {isLuna ? (
         <div className="absolute inset-0 overflow-hidden pointer-events-none">
            <div className="absolute inset-0 bg-gradient-to-b from-[#FAF8F5] via-[#F4EFE6] to-[#FAF8F5]" />
            <div className="absolute -top-32 -left-24 h-96 w-96 rounded-full bg-[#7A0018]/[0.06] blur-[100px]" />
            <div className="absolute -bottom-40 -right-20 h-[30rem] w-[30rem] rounded-full bg-[#D4AF37]/[0.09] blur-[110px]" />
            <div className="absolute top-16 left-[12%] h-1.5 w-1.5 rounded-full bg-[#7A0018]/30 animate-pulse" />
            <div className="absolute top-32 right-[18%] h-2 w-2 rounded-full bg-[#D4AF37]/60 animate-pulse" />
            <div className="absolute bottom-24 left-[28%] h-1 w-1 rounded-full bg-[#7A0018]/30 animate-pulse" />
            <Image src="/icons/moon.svg" alt="" width={500} height={500} className="absolute -right-24 top-24 w-80 opacity-[0.06] md:right-0 md:top-16 md:w-[26rem]" />
         </div>
      ) : (
         <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full h-[500px] bg-gradient-to-b from-white to-transparent -z-10" />
      )}

      <div className="w-full max-w-4xl my-10 relative z-10">
        
        {/* Header con Pulsante Indietro */}
        <div className="flex flex-col md:flex-row items-center justify-between mb-8 gap-6">
          <div className="flex items-center gap-4 self-start md:self-auto">
             <Link href="/admin" className={clsx("p-3 rounded-full border transition shadow-sm group", isLuna ? "bg-white border-[#E8E1D9] hover:border-[#7A0018] hover:text-[#7A0018] text-slate-600" : "bg-white border-slate-200 hover:bg-slate-100 text-slate-600")}>
                <ArrowLeft size={20} />
             </Link>
             <div className="text-left">
                <div className={clsx("inline-flex items-center gap-2 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest mb-1", isLuna ? "bg-[#7A0018]/5 text-[#7A0018] border border-[#7A0018]/15" : "bg-slate-200/50 text-slate-600 border border-slate-200")}>
                  <Lock size={10} /> Admin Dashboard
                </div>
                <h1 className={clsx("transition-colors duration-500", isLuna ? "flex flex-col leading-none" : "text-3xl md:text-4xl font-extrabold tracking-tight text-slate-900")}>
                  {isLuna ? (
                    <>
                      <span className="font-luna text-4xl md:text-5xl text-[#7A0018]" style={{ fontFeatureSettings: '"liga" 1, "calt" 1' }}>Luna</span>
                      <span className="mt-1 pl-1 font-serif text-[10px] uppercase tracking-[0.45em] text-[#7A0018]/80">Events · Mail Studio</span>
                    </>
                  ) : <>TSC Mailer <span className={theme.accentText}>Pro</span></>}
                </h1>
             </div>
          </div>

          {/* MENU TABS */}
          <div className={clsx("flex backdrop-blur-sm p-1 rounded-full border", isLuna ? "bg-white/70 border-[#E8E1D9] shadow-sm" : "bg-slate-200/20 border-slate-200/10")}>
            <button 
              onClick={() => setActiveTab('write')}
              className={clsx(
                "px-5 py-2 rounded-full font-bold text-sm transition-all flex items-center gap-2",
                activeTab === 'write' 
                  ? (isLuna ? "bg-[#7A0018] text-white shadow-md shadow-[#7A0018]/20" : "bg-slate-900 text-white shadow-lg")
                  : (isLuna ? "text-slate-500 hover:text-[#7A0018]" : "text-slate-500 hover:text-slate-900")
              )}
            >
              <Send size={16} /> <span className="hidden sm:inline">Nuova Email</span>
            </button>
            <button 
              onClick={() => setActiveTab('history')}
              className={clsx(
                "px-5 py-2 rounded-full font-bold text-sm transition-all flex items-center gap-2",
                activeTab === 'history' 
                  ? (isLuna ? "bg-[#7A0018] text-white shadow-md shadow-[#7A0018]/20" : "bg-slate-900 text-white shadow-lg")
                  : (isLuna ? "text-slate-500 hover:text-[#7A0018]" : "text-slate-500 hover:text-slate-900")
              )}
            >
              <History size={16} /> <span className="hidden sm:inline">Storico</span>
            </button>
          </div>
        </div>

        {/* Card Principale */}
        <div className={clsx("backdrop-blur-xl rounded-3xl md:rounded-[2rem] shadow-2xl border p-6 md:p-10 relative overflow-hidden min-h-[600px] transition-all duration-500", theme.bgCard)}>
          
          {/* TAB 1: SCRIVI EMAIL */}
          {activeTab === 'write' && (
            <div className="animate-in fade-in slide-in-from-left-4 duration-300">
               <form onSubmit={handleSubmit} className="space-y-6">
                {isLuna && (
                  <div className="border-b border-[#E8E1D9] pb-5">
                    <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-[#7A0018]">Comunicazioni riservate</p>
                    <h2 className="mt-2 font-serif text-2xl text-slate-900">Una nota, con cura.</h2>
                    <p className="mt-1 text-sm font-light text-slate-500">Prepara un messaggio elegante per i tuoi ospiti.</p>
                  </div>
                )}
                
                {/* SELETTORE MITTENTE (3 Opzioni) */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  
                  {/* Tasto 1: ADMIN */}
                  <button
                    type="button"
                    onClick={() => setSenderType('info')}
                    className={clsx(
                      "flex flex-col items-center justify-center gap-2 py-4 rounded-xl border transition-all duration-300 text-center px-2",
                      senderType === 'info' 
                        ? (isLuna ? "bg-[#7A0018] border-[#7A0018] text-white shadow-lg shadow-[#7A0018]/15 scale-[1.02]" : "bg-slate-900 text-white border-slate-900 shadow-lg scale-[1.02]")
                        : (isLuna ? "bg-white/70 text-slate-500 border-[#E8E1D9] hover:bg-white hover:border-[#7A0018]/40" : "bg-white text-slate-500 border-slate-200 hover:bg-slate-50")
                    )}
                  >
                    <Briefcase size={24} className="shrink-0" /> 
                    <div className="flex flex-col leading-none gap-1">
                        <span className="font-bold text-sm">Amministrazione</span>
                        <span className="text-[10px] opacity-70">info@tsccaffe.it</span>
                    </div>
                  </button>

                  {/* Tasto 2: SUPPORTO */}
                  <button
                    type="button"
                    onClick={() => setSenderType('supporto')}
                    className={clsx(
                      "flex flex-col items-center justify-center gap-2 py-4 rounded-xl border transition-all duration-300 text-center px-2",
                      senderType === 'supporto' 
                        ? (isLuna ? "bg-[#7A0018] border-[#7A0018] text-white shadow-lg shadow-[#7A0018]/15 scale-[1.02]" : "bg-[#06b6d4] text-white border-[#06b6d4] shadow-lg shadow-cyan-200 scale-[1.02]")
                        : (isLuna ? "bg-white/70 text-slate-500 border-[#E8E1D9] hover:bg-white hover:border-[#7A0018]/40" : "bg-white text-slate-500 border-slate-200 hover:bg-slate-50")
                    )}
                  >
                    <Headphones size={24} className="shrink-0" />
                    <div className="flex flex-col leading-none gap-1">
                        <span className="font-bold text-sm">Supporto</span>
                        <span className="text-[10px] opacity-70">supporto@tsccaffe.it</span>
                    </div>
                  </button>

                   {/* Tasto 3: LUNA EVENTS (STILE PREMIUM) */}
                   <button
                    type="button"
                    onClick={() => setSenderType('luna')}
                    className={clsx(
                      "flex flex-col items-center justify-center gap-1 py-3 rounded-xl border transition-all duration-300 text-center px-2 relative overflow-hidden group",
                      senderType === 'luna' 
                        ? "bg-[#FAF8F5] border-[#7A0018] ring-2 ring-[#7A0018]/10 shadow-lg shadow-[#7A0018]/10 scale-[1.03] z-10"
                        : (isLuna ? "bg-white/70 text-slate-500 border-[#E8E1D9] hover:bg-white hover:border-[#7A0018]/40" : "bg-white text-slate-400 border-slate-200 hover:bg-slate-50")
                    )}
                  >
                    {senderType === 'luna' && <Sparkles size={16} className="absolute top-2 right-2 text-[#D4AF37]" />}
                    
                    {/* LOGO LUNA */}
                    <div className="flex flex-col items-center leading-none mt-1">
                        <span className={clsx("text-3xl", senderType === 'luna' ? "text-[#7A0018]" : "text-current")} style={{ fontFamily: 'var(--font-luna)' }}>Luna</span>
                        <span className={clsx("text-[9px] uppercase tracking-[0.2em] font-light -mt-0.5 ml-1", senderType === 'luna' ? "text-[#7A0018]" : "text-current")}>Events</span>
                    </div>

                    <span className="text-[10px] opacity-70 mt-2 font-sans">info@lunaevents.it</span>
                  </button>
                </div>

                {isLuna && (
                  <div className="group">
                    <label htmlFor="customerName" className="block text-xs font-bold uppercase tracking-wider mb-2 ml-1 text-[#8A8580]">
                      Nome cliente
                    </label>
                    <div className="relative">
                      <div className={clsx("absolute left-4 top-1/2 -translate-y-1/2 transition-colors", theme.iconColor)}>
                        <User size={18} />
                      </div>
                      <input
                        id="customerName"
                        type="text"
                        name="customerName"
                        autoComplete="name"
                        value={customerName}
                        onChange={(event) => setCustomerName(event.target.value)}
                        placeholder="Es. Maria Rossi"
                        className={clsx("w-full rounded-xl py-3.5 pl-12 pr-4 outline-none transition-all", theme.inputBg, theme.ringFocus)}
                      />
                    </div>
                    <p className="mt-2 ml-1 text-xs text-slate-400">
                      Il saluto nel messaggio e nell’email si aggiorna mentre scrivi.
                    </p>
                  </div>
                )}

                <div className="grid md:grid-cols-2 gap-6">
                  <div className="group">
                    <label className={clsx("block text-xs font-bold uppercase tracking-wider mb-2 ml-1", isLuna ? "text-[#8A8580]" : "text-slate-400")}>A Chi Scriviamo?</label>
                    <div className="relative">
                      <div className={clsx("absolute left-4 top-1/2 -translate-y-1/2 transition-colors", theme.iconColor)}><User size={18} /></div>
                      <input 
                        type="email" 
                        name="to" 
                        placeholder="cliente@email.com" 
                        required 
                        className={clsx("w-full rounded-xl py-3.5 pl-12 pr-4 outline-none transition-all", theme.inputBg, theme.ringFocus)} 
                      />
                    </div>
                  </div>

                  <div className="group">
                    <label className={clsx("block text-xs font-bold uppercase tracking-wider mb-2 ml-1", isLuna ? "text-[#8A8580]" : "text-slate-400")}>Oggetto</label>
                    <div className="relative">
                      <div className={clsx("absolute left-4 top-1/2 -translate-y-1/2 transition-colors", theme.iconColor)}><Mail size={18} /></div>
                      <input 
                        type="text" 
                        name="subject" 
                        placeholder="Oggetto..." 
                        required 
                        className={clsx("w-full rounded-xl py-3.5 pl-12 pr-4 font-bold outline-none transition-all", theme.inputBg, theme.ringFocus)} 
                      />
                    </div>
                  </div>
                </div>

                <div className="group">
                  <label className={clsx("block text-xs font-bold uppercase tracking-wider mb-2 ml-1", isLuna ? "text-[#8A8580]" : "text-slate-400")}>Messaggio</label>
                  <div className="relative">
                    <div className={clsx("absolute left-4 top-5 transition-colors", theme.iconColor)}><FileText size={18} /></div>
                    <textarea 
                      name="message" 
                      rows={10} 
                      placeholder={messagePlaceholder}
                      required 
                      className={clsx("w-full rounded-xl py-4 pl-12 pr-4 outline-none transition-all resize-none leading-relaxed text-sm", theme.inputBg, theme.ringFocus)}
                    />
                  </div>
                </div>

                {status.msg && (
                  <div className={clsx("p-4 rounded-xl flex items-center gap-3 animate-in slide-in-from-top-2 fade-in", 
                    status.type === 'success' 
                      ? "bg-emerald-500/10 text-emerald-600 border border-emerald-500/20" 
                      : "bg-red-500/10 text-red-600 border border-red-500/20"
                  )}>
                    {status.type === 'success' ? <CheckCircle size={20} /> : <AlertCircle size={20} />}
                    <span className="font-bold text-sm">{status.msg}</span>
                  </div>
                )}

                <button 
                  type="submit" 
                  disabled={loading} 
                  className={clsx(
                    "w-full py-4 rounded-xl font-bold text-lg flex items-center justify-center gap-2 hover:shadow-lg active:scale-[0.98] transition-all duration-300 disabled:opacity-70 disabled:cursor-not-allowed group",
                    theme.btnPrimary
                  )}
                >
                  {loading ? <><Loader2 className="animate-spin" /> Invio...</> : <>Invia Email <Send size={20} className="group-hover:translate-x-1 transition-transform" /></>}
                </button>
              </form>
            </div>
          )}

          {/* TAB 2: STORICO (Adattato ai colori) */}
          {activeTab === 'history' && (
            <div className="animate-in fade-in slide-in-from-right-4 duration-300 h-full">
              <div className="flex justify-between items-center mb-6">
                <h3 className={clsx("font-bold text-lg", isLuna ? "font-serif text-slate-900" : "text-slate-800")}>Ultimi Invii</h3>
                <button onClick={fetchLogs} className={clsx("p-2 transition-colors", isLuna ? "text-slate-400 hover:text-[#7A0018]" : "text-slate-400 hover:text-[#06b6d4]")} title="Aggiorna">
                   <RefreshCw size={20} className={clsx(loadingLogs && "animate-spin")} />
                </button>
              </div>

              {loadingLogs && logs.length === 0 ? (
                <div className="text-center py-20 text-slate-400">Caricamento storico...</div>
              ) : logs.length === 0 ? (
                <div className="text-center py-20 text-slate-400 flex flex-col items-center gap-3">
                  <History size={40} strokeWidth={1} />
                  <p>Nessuna email inviata (o database vuoto).</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className={clsx("text-xs uppercase border-b", isLuna ? "text-[#8A8580] border-[#E8E1D9]" : "text-slate-400 border-slate-100")}>
                        <th className="py-3 px-2 font-bold">Data</th>
                        <th className="py-3 px-2 font-bold">A Chi</th>
                        <th className="py-3 px-2 font-bold">Oggetto</th>
                        <th className="py-3 px-2 font-bold">Mittente</th>
                        <th className="py-3 px-2 font-bold text-right">Stato</th>
                      </tr>
                    </thead>
                    <tbody className="text-sm">
                      {logs.map((log) => (
                        <tr key={log.id} className={clsx("border-b transition-colors group", isLuna ? "border-[#F0EBE5] hover:bg-[#FAF8F5]" : "border-slate-50 hover:bg-slate-50/50")}>
                          <td className="py-3 px-2 text-slate-500 font-mono text-xs">
                            {new Date(log.created_at).toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit', hour: '2-digit', minute:'2-digit' })}
                          </td>
                          <td className={clsx("py-3 px-2 font-medium", isLuna ? "text-slate-700" : "text-slate-700")}>{log.recipient}</td>
                          <td className="py-3 px-2 text-slate-500 truncate max-w-[150px]">{log.subject}</td>
                          <td className="py-3 px-2">
                             {log.sender_type === 'supporto' ? (
                                <span className="text-[10px] font-bold bg-cyan-100 text-cyan-700 px-2 py-0.5 rounded-full uppercase">Supporto</span>
                             ) : log.sender_type === 'luna' ? (
                                <span className="text-[10px] font-bold bg-[#FAF8F5] text-[#7A0018] border border-[#E8E1D9] px-2 py-0.5 rounded-full uppercase flex items-center gap-1 w-fit" style={{ fontFamily: 'var(--font-luna)' }}>Luna</span>
                             ) : (
                                <span className="text-[10px] font-bold bg-slate-100 text-slate-700 px-2 py-0.5 rounded-full uppercase">Admin</span>
                             )}
                          </td>
                          <td className="py-3 px-2 text-right">
                            <span className="text-emerald-500 font-bold flex items-center justify-end gap-1 text-xs">
                               <CheckCircle size={12} /> Inviata
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

        </div>
      </div>
    </div>
  );
}
