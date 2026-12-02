import Link from "next/link";
import { Check, Truck, MessageCircle, Phone, Home } from "lucide-react";
import OrderQRSection from "@/components/OrderQRSection"; 
import PaymentStatusRefresh from "./PaymentStatusRefresh";
import { createClient } from "@supabase/supabase-js"; 

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const supabase = createClient(supabaseUrl, supabaseKey);

type Props = {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}

export default async function SuccessPage({ searchParams }: Props) {
  const params = await searchParams;
  
  let orderId = params.order_id;
  if (Array.isArray(orderId)) orderId = orderId[0];
  const finalOrderId = orderId || ""; 

  let showTicket = false;
  let orderAddress = ""; 
  let isPaymentConfirmed = false;

  // 1. Logica di conferma e recupero dati
  if (finalOrderId) {
    try {
      // La pagina di ritorno non marca mai l'ordine come pagato: lo fa il webhook
      // Stripe dopo aver verificato la firma e lo stato della sessione.
      const { data: orderData, error } = await supabase
        .from('web_orders')
        .select('address, status')
        .eq('id', finalOrderId)
        .single();

      if (orderData && !error) {
        orderAddress = orderData.address || ""; 
        isPaymentConfirmed = orderData.status === 'pagato_online';
        if (isPaymentConfirmed && orderAddress === 'RITIRO IN SEDE') {
          showTicket = true;
        }
      }
    } catch (err) {
      console.error("Errore durante la gestione post-pagamento:", err);
    }
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 p-6 pt-12 animate-fade-in">
      {finalOrderId && !isPaymentConfirmed && <PaymentStatusRefresh />}
      <div className="bg-white p-0 rounded-[2.5rem] shadow-2xl shadow-emerald-100/50 border border-slate-100 text-center relative overflow-hidden max-w-sm w-full">
        
        <div className="absolute top-0 left-0 w-full h-40 bg-gradient-to-b from-emerald-50 to-white z-0" />
        
        <div className="relative z-10 flex flex-col items-center p-8 pb-2">
          
          <div className="w-20 h-20 bg-white rounded-full flex items-center justify-center mb-4 shadow-xl shadow-emerald-100 border-4 border-emerald-50 animate-bounce-slow">
            <Check size={32} strokeWidth={3} className="text-emerald-500" />
          </div>

          <h1 className="text-2xl font-black text-slate-800 mb-2 tracking-tight">
            {isPaymentConfirmed ? "Ordine Confermato!" : "Pagamento in verifica"}
          </h1>
          
          <p className="text-slate-500 font-medium text-sm leading-relaxed mb-6 px-2">
            {isPaymentConfirmed
              ? "Grazie! Il pagamento è andato a buon fine. La tua colazione è in preparazione."
              : "Stiamo verificando il pagamento. Se hai completato il pagamento, aggiorna questa pagina tra qualche secondo."}
          </p>

          {/* CONDIZIONE: Ticket o Spedizione */}
          {finalOrderId && isPaymentConfirmed ? (
             showTicket ? (
               <div className="w-full animate-fade-in-up">
                 <OrderQRSection orderId={finalOrderId} />
               </div>
             ) : (
               <div className="bg-emerald-50 p-5 rounded-2xl w-full border border-emerald-100 flex flex-col items-center gap-2 mb-4 animate-fade-in-up">
                  <div className="bg-white p-3 rounded-full shadow-sm text-emerald-600 mb-1">
                      <Truck size={28} />
                  </div>
                  <div>
                      <p className="text-sm text-emerald-900 font-bold">Consegna a Domicilio</p>
                      <p className="text-xs text-emerald-700/80 mt-1 leading-snug">
                          Il tuo ordine verrà consegnato all&apos;indirizzo indicato: <br/>
                          <span className="font-semibold italic text-emerald-800 mt-1 block">
                            {orderAddress || "Indirizzo in fase di elaborazione..."}
                          </span>
                      </p>
                  </div>
               </div>
             )
          ) : finalOrderId ? (
             <div className="p-4 bg-amber-50 rounded-xl border border-amber-100 mb-4">
               <p className="text-amber-700 text-xs font-bold">Ordine in attesa di conferma Stripe</p>
             </div>
          ) : (
             <div className="p-4 bg-red-50 rounded-xl border border-red-100 mb-4">
               <p className="text-red-500 text-xs font-bold uppercase">ID Ordine non trovato</p>
             </div>
          )}

        </div>

        {/* FOOTER CON BOTTONI AZIONE */}
        <div className="bg-white p-6 pt-2 border-t border-slate-50 mt-2">
          <div className="space-y-3 w-full">
            
            {/* WHATSAPP */}
            <a
              href={`https://wa.me/393715428345?text=${encodeURIComponent(
                `Ciao! Ho appena completato l'ordine #${finalOrderId} per la colazione sul sito. Avrei bisogno di un'informazione...`
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full bg-[#25D366] hover:bg-[#20bd5a] text-white py-3.5 rounded-xl font-bold shadow-lg shadow-green-100 transition-all transform active:scale-95 flex items-center justify-center gap-2 text-sm"
            >
              <MessageCircle size={20} fill="white" />
              Contattaci su WhatsApp
            </a>

            {/* CHIAMATA */}
            <a
              href="tel:+393715428345"
              className="w-full bg-slate-100 hover:bg-slate-200 text-slate-700 py-3.5 rounded-xl font-bold transition-all transform active:scale-95 flex items-center justify-center gap-2 text-sm"
            >
              <Phone size={18} />
              Chiamaci in sede
            </a>

            {/* TORNA ALLA HOME */}
            <Link 
              href="/" 
              className="block w-full bg-slate-900 hover:bg-slate-800 text-white py-3.5 rounded-xl font-bold transition-all transform active:scale-95 flex items-center justify-center gap-2 shadow-xl shadow-slate-200 text-sm"
            >
              <Home size={18} /> Torna alla Home
            </Link>

          </div>
        </div>

      </div>
    </div>
  );
}
