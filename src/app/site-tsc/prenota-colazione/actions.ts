"use server";

import { supabase } from "@/lib/supabase";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import Stripe from "stripe";
import { createClient } from "@supabase/supabase-js";
import { DRINKS_DATA, PASTRIES_DATA, PRICE_SPREMUTA, PRICE_SUCCO, PRICE_CONFEZIONE_REGALO } from "@/lib/schemas";
import { sendFinalTelegramMessage, sendPendingTelegramMessage, telegramRequest, withTelegramMessageMarker } from "@/lib/colazione-telegram";
import { verifyDeliveryPayload, type DeliveryQuotePayload } from "@/lib/delivery-security";
import { getBreakfastAvailability, type BreakfastDayAvailability } from "@/lib/breakfast-availability";
import { getDateKeyInTimeZone, getMinutesInTimeZone, isValidDateKey } from "@/lib/date-time";
import { calculateDeliveryTariff } from "@/lib/delivery-pricing";

const TIME_ZONE = "Europe/Rome";

async function updateOrderNotificationFields(orderId: string, fields: Record<string, unknown>) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const database = url && serviceKey
    ? createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } })
    : supabase;
  return database.from("web_orders").update(fields).eq("id", orderId);
}

// --- 1. FUNZIONI DI SUPPORTO SERVER ---

/**
 * Ricalcola il prezzo di un singolo item basandosi solo sui dati ufficiali in schemas.ts
 */
const getPriceServer = (name: string) => {
  // Cerca nei drink
  const drink = DRINKS_DATA.find(d => name.includes(d.label));
  if (drink) {
    let price = drink.price || 0;
    // Logica Extra Ginseng/Dimensione da page.tsx
    if (name.toLowerCase().includes("grande")) {
      price += name.toLowerCase().includes("ginseng") ? 0.30 : 0.20;
    }
    return price;
  }
  // Cerca nei dolci
  const pastry = PASTRIES_DATA.find(p => name.includes(p.label));
  if (pastry) return pastry.price || 0;

  return 0;
};

// --- 2. ACTION PRINCIPALE ---

type SubmitOrderState = {
  success: boolean;
  message: string;
  errors?: Record<string, string[]>;
  orderId?: string;
};

type CartItem = { name: string; qty: number };

export async function submitOrder(_prevState: SubmitOrderState, formData: FormData): Promise<SubmitOrderState> {
  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY as string, {
    // @ts-expect-error Il progetto usa la versione API Stripe già configurata, precedente ai tipi dell'SDK installato.
    apiVersion: "2025-01-27.acacia",
    typescript: true,
  });

  // Estrazione dati base
  const paymentMethod = formData.get("paymentMethod") as string;
  if (paymentMethod !== "card" && paymentMethod !== "instore") {
    return { success: false, message: "Metodo di pagamento non valido." };
  }
  const promoCodeId = formData.get("promoCodeId") as string | null;
  const preferredDate = String(formData.get("preferredDate") || "");
  const preferredTime = formData.get("preferredTime") as string;
  const cartDetailsStr = formData.get("cartDetails") as string;
  const clientTotalPrice = parseFloat(formData.get("totalPrice") as string);
  const giftBoxSelected = formData.get("giftBoxSelected") === "si";
  
  let parsedCart: CartItem[] = [];
  try {
    const rawCart: unknown = JSON.parse(cartDetailsStr || "[]");
    if (!Array.isArray(rawCart) || !rawCart.every((item) =>
      item && typeof item.name === "string" && Number.isInteger(item.qty) && item.qty > 0
    )) {
      return { success: false, message: "Il carrello non è valido." };
    }
    parsedCart = rawCart as CartItem[];
  } catch {
    return { success: false, message: "Errore nel carrello." };
  }

  // --- 🔒 SICUREZZA 1: VALIDAZIONE DATA, APERTURA E ORARI ---
  if (!isValidDateKey(preferredDate)) {
    return { success: false, message: "Seleziona una data valida per la colazione." };
  }
  const now = new Date();
  const todayInRome = getDateKeyInTimeZone(now, TIME_ZONE);
  if (preferredDate < todayInRome) {
    return { success: false, message: "La data selezionata è già passata. Scegli un altro giorno." };
  }

  let selectedDayAvailability: BreakfastDayAvailability | undefined;
  try {
    const availability = await getBreakfastAvailability(preferredDate, preferredDate);
    selectedDayAvailability = availability[preferredDate];
  } catch (error) {
    console.error("Errore verifica data colazione:", error instanceof Error ? error.message : error);
    return { success: false, message: "Non riesco a verificare la disponibilità. Riprova tra poco." };
  }

  if (!selectedDayAvailability?.available) {
    return { success: false, message: "La data scelta non è disponibile per le colazioni. Seleziona un altro giorno." };
  }
  if (!selectedDayAvailability.times.includes(preferredTime)) {
    return { success: false, message: "L'orario scelto non rientra negli orari di apertura per le colazioni." };
  }

  // Il preavviso di 45 minuti si applica solo alle prenotazioni per oggi.
  if (preferredDate === todayInRome) {
    const nowInMinutes = getMinutesInTimeZone(now, TIME_ZONE);
    const [hours, minutes] = preferredTime.split(":").map(Number);
    if (hours * 60 + minutes < nowInMinutes + 45) {
      return {
        success: false,
        message: "Tempo di preparazione insufficiente. Scegli un orario più avanti o un altro giorno.",
      };
    }
  }

  // --- 🔒 SICUREZZA 2: VERIFICA INDIRIZZO, RICALCOLO TARIFFA E PREZZI ---
  const deliveryType = String(formData.get("deliveryType") || "");
  if (deliveryType !== "domicilio" && deliveryType !== "ritiro") {
    return { success: false, message: "Seleziona consegna a domicilio o ritiro." };
  }
  const submittedAddress = deliveryType === "ritiro" ? "RITIRO IN SEDE" : String(formData.get("address") || "").trim();
  let deliveryQuote: DeliveryQuotePayload | null = null;
  if (deliveryType === "domicilio") {
    const quoteToken = String(formData.get("deliveryQuoteToken") || "");
    deliveryQuote = verifyDeliveryPayload<DeliveryQuotePayload>(quoteToken, "delivery-quote");
    if (!deliveryQuote || deliveryQuote.address !== submittedAddress) {
      return { success: false, message: "Verifica nuovamente l'indirizzo di consegna prima di inviare l'ordine." };
    }
  }
  const deliveryTariff = deliveryQuote
    ? calculateDeliveryTariff(deliveryQuote.carDistanceMeters, deliveryQuote.bikeDistanceMeters)
    : null;
  if (deliveryQuote && (!deliveryTariff || deliveryTariff.fee !== deliveryQuote.fee)) {
    return { success: false, message: "Il preventivo di consegna non è più valido. Verifica nuovamente l'indirizzo." };
  }
  const deliveryFee = deliveryTariff?.fee || 0;

  // I prezzi dei prodotti vengono ricalcolati dai listini server. Coupon applicato solo al cibo.
  let merchandiseSubtotal = 0;
  parsedCart.forEach((item) => {
    if (item.name.includes("Spremuta")) {
      merchandiseSubtotal += PRICE_SPREMUTA * item.qty;
    } else if (item.name.includes("Succo")) {
      merchandiseSubtotal += PRICE_SUCCO * item.qty;
    } else if (item.name.includes("🎁 Confezione Regalo")) {
      merchandiseSubtotal += PRICE_CONFEZIONE_REGALO * item.qty;
    } else if (!item.name.startsWith("🎟️") && !item.name.startsWith("🎁") && !item.name.includes("Stripe") && !item.name.includes("Spedizione")) {
      merchandiseSubtotal += getPriceServer(item.name) * item.qty;
    }
  });

  let serverDiscount = 0;
  let appliedPromoCode: string | null = null;
  if (promoCodeId) {
    const { data: promo } = await supabase.from("promo_codes").select("*").eq("id", promoCodeId).single();
    if (!promo || !promo.is_active || (promo.expires_at && new Date(promo.expires_at) < new Date()) || (promo.max_uses && promo.current_uses >= promo.max_uses)) {
      return { success: false, message: "Il codice promozionale non è più valido. Rimuovilo e riprova." };
    }
    appliedPromoCode = promo.code;
    serverDiscount = promo.discount_type === "percentage"
      ? Math.round((merchandiseSubtotal * (promo.discount_value / 100)) * 100) / 100
      : Number(promo.discount_value);
    serverDiscount = Math.min(merchandiseSubtotal, serverDiscount);
  }

  const serverSubtotal = merchandiseSubtotal - serverDiscount + deliveryFee;
  let stripeFee = paymentMethod === "card" ? Math.round(((serverSubtotal * 0.015) + 0.25) * 100) / 100 : 0;
  const totalBeforeRounding = serverSubtotal + stripeFee;
  const remainder = Math.round((totalBeforeRounding % 0.10) * 100);
  let finalServerTotal = totalBeforeRounding;
  let roundingDiscount = 0;
  if (remainder >= 7) {
    finalServerTotal = Math.ceil(totalBeforeRounding * 10) / 10;
    if (paymentMethod === "card") stripeFee += finalServerTotal - totalBeforeRounding;
  } else if (remainder >= 1 && remainder <= 3) {
    finalServerTotal = Math.floor(totalBeforeRounding * 10) / 10;
    if (paymentMethod === "card") stripeFee += finalServerTotal - totalBeforeRounding;
  } else if (remainder >= 4 && remainder <= 6) {
    finalServerTotal = Math.floor(totalBeforeRounding * 10) / 10;
    roundingDiscount = Math.round((totalBeforeRounding - finalServerTotal) * 100) / 100;
  }
  finalServerTotal = Math.round(finalServerTotal * 100) / 100;

  if (!Number.isFinite(clientTotalPrice) || Math.abs(finalServerTotal - clientTotalPrice) > 0.01) {
    return { success: false, message: "Il totale è cambiato o non corrisponde. Aggiorna il carrello e riprova." };
  }

  // --- 3. SALVATAGGIO ---
  const address = submittedAddress;
  const receiptItems = parsedCart.filter((item) =>
    !item.name.startsWith("🎟️") && !item.name.startsWith("🎁 Sconto") &&
    !item.name.includes("Stripe") && !item.name.includes("Spedizione")
  );
  const orderLines = receiptItems.map((item) => `• ${item.qty}x ${item.name}`);
  if (appliedPromoCode && serverDiscount > 0) orderLines.push(`• 1x 🎟️ Codice: ${appliedPromoCode} (-€${serverDiscount.toFixed(2)})`);
  if (deliveryQuote && deliveryFee > 0) {
    const routeDistance = deliveryTariff!.vehicle === "bici elettrica" ? deliveryQuote.bikeDistanceMeters : deliveryQuote.carDistanceMeters;
    const distanceText = routeDistance === null ? "" : ` (${(routeDistance / 1000).toLocaleString("it-IT", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} km, ${deliveryTariff!.vehicle})`;
    orderLines.push(`• 1x 🚚 Spedizione${distanceText}: €${deliveryFee.toFixed(2)}`);
  }
  if (paymentMethod === "card") orderLines.push(`• 1x Commissioni Stripe: €${stripeFee.toFixed(2)}`);
  if (roundingDiscount > 0) orderLines.push(`• 1x 🎁 Sconto Arrotondamento: -€${roundingDiscount.toFixed(2)}`);
  const orderSummary = orderLines.join("\n");

  let finalNotes = `--- DETTAGLI SCONTRINO ---\n${orderSummary}\n\n--- NOTE CLIENTE ---\n${formData.get("notes") || 'Nessuna'}`;
  if (giftBoxSelected) finalNotes += `\n\n🎁 *CONFEZIONE REGALO RICHIESTA*`;

  const { data: orderData, error } = await supabase.from("web_orders").insert({
    full_name: formData.get("fullName"),
    phone: formData.get("phone"),
    address: address,
    delivery_type: deliveryType,
    preferred_date: preferredDate,
    preferred_time: preferredTime, 
    payment_method: paymentMethod, 
    box_type: formData.get("boxType") || "Colazione", 
    notes: finalNotes,
    quantity: Number(formData.get("quantity") || 1),
    total_price: finalServerTotal, 
    status: paymentMethod === 'card' ? 'bozza_in_attesa' : 'da_pagare_in_sede',
    promo_code_id: promoCodeId || null,
    discount_applied: serverDiscount,
  }).select().single();

  if (error || !orderData) {
    console.error("Errore Supabase:", error);
    return { success: false, message: "Errore tecnico salvataggio." };
  }

  if (promoCodeId) await supabase.rpc('increment_promo_uses', { p_promo_id: promoCodeId });

  // --- 4. GESTIONE STRIPE ---
  let stripeSessionUrl = "";

  if (paymentMethod === 'card') {
    const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || "http://tsccaffe.it";
    try {
      const session = await stripe.checkout.sessions.create({
        payment_method_types: ["card"],
        line_items: [{
          price_data: {
            currency: "eur",
            product_data: {
              name: `Ordine #${orderData.id.toString().slice(-5)} - TSC Caffè`,
              description: `Colazione per ${orderData.full_name}`,
            },
            unit_amount: Math.round(finalServerTotal * 100),
          },
          quantity: 1,
        }],
        mode: "payment",
        client_reference_id: orderData.id,
        metadata: { order_id: orderData.id },
        success_url: `${baseUrl}/success-colazione?order_id=${orderData.id}`,
        cancel_url: `${baseUrl}/prenota-colazione`, 
      });
      if (!session.url) return { success: false, message: "Impossibile avviare il pagamento Stripe." };
      stripeSessionUrl = session.url;

      try {
        const telegramMessageId = await sendPendingTelegramMessage(orderData);
        const notesWithMarker = withTelegramMessageMarker(orderData.notes, orderData.id, telegramMessageId);
        const { error: telegramLinkError } = await updateOrderNotificationFields(orderData.id, { notes: notesWithMarker });
        if (telegramLinkError) {
          console.error("Errore salvataggio ID messaggio Telegram:", telegramLinkError.message);
          try { await telegramRequest("deleteMessage", { message_id: telegramMessageId }); } catch { /* best effort */ }
        }
      } catch (telegramError) {
        // Il cliente deve poter raggiungere Stripe anche se Telegram è indisponibile.
        console.error("Errore notifica Telegram ordine in attesa:", telegramError);
      }

    } catch (e) {
      console.error("Stripe error:", e);
      return { success: false, message: "Errore Stripe." };
    }
  }

  if (paymentMethod !== "card") {
    try {
      await sendFinalTelegramMessage(orderData, "da_pagare_in_sede");
    } catch (telegramError) {
      // L'ordine resta valido anche se il bot Telegram è momentaneamente indisponibile.
      console.error("Errore notifica Telegram ordine in sede:", telegramError);
    }
  }

  // Eseguiamo il redirect FUORI dal try/catch per evitare l'errore NEXT_REDIRECT
  if (stripeSessionUrl) {
    redirect(stripeSessionUrl);
  }

  revalidatePath("/admin"); 
  return { success: true, message: "Ordine inviato con successo!", orderId: orderData.id };
}

// Lo stato pagato viene aggiornato esclusivamente dal webhook Stripe verificato.
