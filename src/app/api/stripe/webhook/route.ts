import { createClient } from "@supabase/supabase-js";
import Stripe from "stripe";
import { NextResponse } from "next/server";
import { buildFinalOrderMessage, getTelegramMessageId, sendFinalTelegramMessage, telegramRequest, type TelegramOrder, withTelegramMessageMarker } from "@/lib/colazione-telegram";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) throw new Error("Configurazione Supabase server mancante.");
  return createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

export async function POST(request: Request) {
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  const stripeSecret = process.env.STRIPE_SECRET_KEY;
  const signature = request.headers.get("stripe-signature");

  if (!webhookSecret || !stripeSecret) {
    console.error("Configurazione webhook Stripe mancante.");
    return NextResponse.json({ error: "Webhook non configurato." }, { status: 500 });
  }
  if (!signature) return NextResponse.json({ error: "Firma Stripe mancante." }, { status: 400 });

  let event: Stripe.Event;
  try {
    const stripe = new Stripe(stripeSecret);
    const rawBody = await request.text();
    event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
  } catch (error) {
    console.error("Firma webhook Stripe non valida:", error instanceof Error ? error.message : "errore sconosciuto");
    return NextResponse.json({ error: "Firma non valida." }, { status: 400 });
  }

  if (event.type !== "checkout.session.completed" && event.type !== "checkout.session.async_payment_succeeded") {
    return NextResponse.json({ received: true });
  }

  const session = event.data.object as Stripe.Checkout.Session;
  if (session.payment_status !== "paid") return NextResponse.json({ received: true, payment: "not_paid" });

  const orderId = session.metadata?.order_id || session.client_reference_id;
  if (!orderId) {
    console.error("Sessione Stripe pagata senza riferimento ordine.");
    return NextResponse.json({ error: "Riferimento ordine mancante." }, { status: 400 });
  }

  try {
    const supabaseAdmin = getSupabaseAdmin();
    const { data: order, error: lookupError } = await supabaseAdmin
      .from("web_orders")
      .select("*")
      .eq("id", orderId)
      .maybeSingle();

    if (lookupError) throw lookupError;
    if (!order) {
      console.error("Ordine Stripe non trovato.", { orderId });
      return NextResponse.json({ error: "Ordine non trovato." }, { status: 404 });
    }
    if (order.payment_method !== "card") return NextResponse.json({ received: true, ignored: "not_card_order" });
    const expectedAmount = Math.round(Number(order.total_price) * 100);
    if (session.currency !== "eur" || session.amount_total !== expectedAmount) {
      console.error("Importo o valuta Stripe non corrispondenti all'ordine.", { orderId });
      return NextResponse.json({ error: "Importo o valuta non corrispondenti." }, { status: 400 });
    }
    if (order.status === "bozza_in_attesa") {
      const { data: updatedOrder, error: updateError } = await supabaseAdmin
        .from("web_orders")
        .update({ status: "pagato_online" })
        .eq("id", orderId)
        .eq("status", "bozza_in_attesa")
        .select("*")
        .maybeSingle();
      if (updateError) throw updateError;
      if (updatedOrder) Object.assign(order, updatedOrder);
    } else if (order.status !== "pagato_online") {
      // Non riattivare ordini annullati o con uno stato diverso da quello atteso.
      return NextResponse.json({ received: true, ignored: "order_not_pending" });
    }

    const telegramOrder = order as TelegramOrder;
    const messageId = getTelegramMessageId(telegramOrder.notes, orderId);
    if (messageId) {
      try {
        await telegramRequest("editMessageText", {
          message_id: messageId,
          text: buildFinalOrderMessage(telegramOrder, "pagato_online"),
        });
      } catch (error) {
        // Retry Stripe: il webhook è idempotente e riproverà a modificare lo stesso messaggio.
        if (!(error instanceof Error && error.message.toLowerCase().includes("message is not modified"))) throw error;
      }
    } else {
      const newMessageId = await sendFinalTelegramMessage(telegramOrder, "pagato_online");
      const notesWithMarker = withTelegramMessageMarker(telegramOrder.notes, orderId, newMessageId);
      const { error: telegramLinkError } = await supabaseAdmin
        .from("web_orders")
        .update({ notes: notesWithMarker })
        .eq("id", orderId);
      if (telegramLinkError) throw telegramLinkError;
    }

    return NextResponse.json({ received: true });
  } catch (error) {
    console.error("Errore gestione webhook ordine Stripe:", error instanceof Error ? error.message : "errore sconosciuto");
    // Risposta non 2xx per consentire a Stripe di ritentare aggiornamento/notifica.
    return NextResponse.json({ error: "Elaborazione webhook non riuscita." }, { status: 500 });
  }
}
