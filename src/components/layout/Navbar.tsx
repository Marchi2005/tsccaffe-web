"use client";

import Link from "next/link";
import Image from "next/image";
import { Menu, X, Send, Coffee } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import clsx from "clsx";

/* --- Profilo del filtro BYD (offset %, valore 0-255 del canale) --- */
const STOPS: [number, number][] = [
  [0, 0x80], [5, 0xa8], [10, 0xd8], [15, 0xf5], [20, 0xff], [25, 0xfb],
  [32, 0xe8], [40, 0xc0], [46, 0x98], [50, 0x80], [54, 0x68], [60, 0x40],
  [68, 0x18], [75, 0x03], [80, 0x00], [85, 0x0b], [90, 0x28], [95, 0x58],
  [100, 0x80],
];

const REF_W = 1280; // larghezza massima della pillola (max-w 80rem): lì il filtro è identico a BYD
const REF_ZONE = 32; // metà dell'altezza della pillola (64px): zona rifrangente verticale in px

function toHex(n: number) {
  return Math.max(0, Math.min(255, Math.round(n))).toString(16).toUpperCase().padStart(2, "0");
}

/* Mappa di displacement calcolata sulle dimensioni reali dell'elemento.
   x: stessa pendenza del desktop a qualsiasi larghezza
   y: zona rifrangente fissa in px ai bordi, neutra al centro */
function mapUri(channel: "r" | "g", axis: "x" | "y", length: number) {
  const len = Math.max(length, 1);
  let stops: [number, number][];

  if (axis === "x") {
    const k = Math.min(1, len / REF_W);
    stops = STOPS.map(([o, v]) => [o, 128 + (v - 128) * k]);
  } else {
    const zone = Math.min(len / 2, REF_ZONE);
    const farStart = ((len - zone) / len) * 100;
    stops = [];
    STOPS.forEach(([o, v]) => {
      if (o <= 50) stops.push([((o / 50) * zone) / len * 100, v]);
    });
    if (len > zone * 2) stops.push([farStart, 0x80]);
    STOPS.forEach(([o, v]) => {
      if (o > 50) stops.push([farStart + ((o - 50) / 50) * (zone / len) * 100, v]);
    });
  }

  const stopsSvg = stops
    .map(([o, v]) => {
      const c = channel === "r" ? `${toHex(v)}0000` : `00${toHex(v)}00`;
      return `<stop offset='${o.toFixed(3)}%' stop-color='#${c}'/>`;
    })
    .join("");

  const vertical = axis === "y";
  const svg =
    `<svg xmlns='http://www.w3.org/2000/svg' width='100' height='100' viewBox='0 0 100 100' preserveAspectRatio='none'>` +
    `<defs><linearGradient id='g' x1='0' y1='0' x2='${vertical ? 0 : 1}' y2='${vertical ? 1 : 0}'>${stopsSvg}</linearGradient></defs>` +
    `<rect width='100' height='100' fill='#808080'/><rect width='100' height='100' fill='url(#g)'/></svg>`;
  return "data:image/svg+xml," + encodeURIComponent(svg);
}

/* Filtro SVG di rifrazione, uno per ogni elemento (barra, dropdown) */
function GlassFilter({ id, w, h }: { id: string; w: number; h: number }) {
  const hMap = useMemo(() => mapUri("r", "x", w), [w]);
  const vMap = useMemo(() => mapUri("g", "y", h), [h]);

  return (
    <svg
      aria-hidden="true"
      width="0"
      height="0"
      style={{
        position: "absolute",
        width: 0,
        height: 0,
        overflow: "hidden",
        pointerEvents: "none",
      }}
    >
      <defs>
        <filter
          id={id}
          x="-5%"
          y="-5%"
          width="110%"
          height="110%"
          colorInterpolationFilters="sRGB"
        >
          <feImage
            href={hMap}
            x="0%"
            y="0%"
            width="100%"
            height="100%"
            result="hMap"
            preserveAspectRatio="none"
          />
          <feImage
            href={vMap}
            x="0%"
            y="0%"
            width="100%"
            height="100%"
            result="vMap"
            preserveAspectRatio="none"
          />
          <feBlend in="hMap" in2="vMap" mode="screen" result="dispMap" />
          <feGaussianBlur in="dispMap" stdDeviation="4" result="smoothMap" />
          <feDisplacementMap
            in="SourceGraphic"
            in2="smoothMap"
            scale="45"
            xChannelSelector="R"
            yChannelSelector="G"
            edgeMode="wrap"
          />
        </filter>
      </defs>
    </svg>
  );
}

/* Misura un elemento (anche se montato dopo, come il dropdown) */
function useSize<T extends HTMLElement>(initial: { w: number; h: number }) {
  const [el, setEl] = useState<T | null>(null);
  const [size, setSize] = useState(initial);

  useEffect(() => {
    if (!el) return;
    const update = () => setSize({ w: el.offsetWidth, h: el.offsetHeight });
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [el]);

  return [setEl, size] as const;
}

export default function Navbar() {
  const [isOpen, setIsOpen] = useState(false);
  const pathname = usePathname();

  // --- FIX DOMINIO LUNA ---
  const [isLunaDomain, setIsLunaDomain] = useState(false);

  useEffect(() => {
    // Controllo se siamo sul dominio lunaevents
    if (typeof window !== "undefined" && window.location.hostname.includes("lunaevents")) {
      setIsLunaDomain(true);
    }
  }, []);

  // La pagina è Luna SE: il percorso inizia con /site-luna (sviluppo) OPPURE siamo sul dominio lunaevents (produzione)
  const isLunaPage = pathname.startsWith("/site-luna") || isLunaDomain;

  // Rifrazione SVG: supportata solo dai browser basati su Chromium (Safari/iOS/Firefox no)
  const [refract, setRefract] = useState(false);
  useEffect(() => {
    const brands = (navigator as Navigator & { userAgentData?: { brands: { brand: string }[] } })
      .userAgentData?.brands;
    setRefract(!!brands?.some((b) => /Chromium/i.test(b.brand)));
  }, []);

  const [barRef, barSize] = useSize<HTMLDivElement>({ w: 360, h: 64 });
  const [dropRef, dropSize] = useSize<HTMLDivElement>({ w: 328, h: 280 });

  // URL del sito principale per i redirect
  const TSC_URL = "https://www.tsccaffe.it";

  const navLinks = [
    { name: "Home", href: "/" },
    { name: "Menu", href: isLunaPage ? `${TSC_URL}/menu` : "/menu" },
    { name: "Servizi & Shop", href: isLunaPage ? `${TSC_URL}/servizi` : "/servizi" },
  ];

  const glassMode = refract ? "on" : "off";

  return (
    // Aggiunto pt-[env(safe-area-inset-top)] al contenitore principale
    <nav className="fixed top-0 inset-x-0 z-50 w-full transition-all duration-300 pt-[env(safe-area-inset-top)]">
      {/* Filtri SVG di rifrazione (identici a BYD, ricalcolati sulle misure reali) */}
      <GlassFilter id="tsc-glass-bar-filter" w={barSize.w} h={barSize.h} />
      <GlassFilter id="tsc-glass-dropdown-filter" w={dropSize.w} h={dropSize.h} />

      {/* Stili vetro e rifrazione della luce (da demo) */}
      <style>{`
        /* ===== VALORI CONDIVISI (pillola + dropdown) ===== */
        .tsc-glass-bar,
        .tsc-glass-dropdown {
          --glass-bg: rgba(255, 255, 255, 0.22);
          --glass-backdrop: blur(10px) brightness(1.1) contrast(0.92) saturate(1.2);
          --glass-shadow:
            rgba(255, 255, 255, 0.4) 0 1px 6px inset,
            rgba(0, 0, 0, 0.1) 0 -5px 5px inset,
            rgba(0, 0, 0, 0.12) 0 6px 24px;
          --glass-ring: linear-gradient(
            178deg,
            rgba(224, 224, 224, 0.5) 0%,
            rgba(255, 255, 255, 0.2) 75%
          );
          --glass-radius: 666px;

          border-radius: var(--glass-radius);
          isolation: isolate;
          background-color: var(--glass-bg);
          box-shadow: var(--glass-shadow);
          transition: 0.3s ease-in-out, background-color 0.6s, box-shadow 0.6s;
        }

        .tsc-glass-bar--luna,
        .tsc-glass-dropdown--luna {
          --glass-bg: rgba(250, 248, 245, 0.3);
          --glass-shadow:
            rgba(255, 255, 255, 0.55) 0 1px 6px inset,
            rgba(122, 0, 24, 0.06) 0 -5px 5px inset,
            rgba(0, 0, 0, 0.1) 0 6px 24px;
          --glass-ring: linear-gradient(
            178deg,
            rgba(232, 225, 217, 0.75) 0%,
            rgba(255, 255, 255, 0.3) 75%
          );
        }

        /* Il dropdown ha angoli meno estremi, ma lo stesso identico vetro */
        .tsc-glass-dropdown {
          --glass-radius: 28px;
        }

        /* Forma a pillola: posizione e misure (sovrascrivono le utility Tailwind del div) */
        nav .tsc-glass-bar {
          top: calc(8px + env(safe-area-inset-top));
          left: 16px;
          right: 16px;
          width: auto;
          height: 64px;
          max-width: 80rem;
          margin-inline: auto;
        }

        /* Bordo luce sfumato */
        .tsc-glass-bar::before,
        .tsc-glass-dropdown::before {
          content: "";
          position: absolute;
          inset: 0;
          z-index: 1;
          pointer-events: none;
          border-radius: var(--glass-radius);
          padding: 1px;
          background: var(--glass-ring);
          -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
          -webkit-mask-composite: xor;
          mask: linear-gradient(#fff 0 0) content-box exclude, linear-gradient(#fff 0 0);
          transition: border-radius 0.3s ease-in-out, background 0.6s;
        }

        /* Vetro (stessi valori ovunque) */
        .tsc-glass-bar::after,
        .tsc-glass-dropdown::after {
          content: "";
          position: absolute;
          inset: 0;
          z-index: 0;
          pointer-events: none;
          isolation: isolate;
          border-radius: var(--glass-radius);
          -webkit-backdrop-filter: var(--glass-backdrop);
          backdrop-filter: var(--glass-backdrop);
          transition: border-radius 0.3s ease-in-out, opacity 0.3s ease-in-out;
        }

        /* Rifrazione: solo dove il browser la supporta (Chromium: desktop + Android) */
        .tsc-glass-bar[data-glass="on"]::after {
          filter: url(#tsc-glass-bar-filter);
        }
        .tsc-glass-dropdown[data-glass="on"]::after {
          filter: url(#tsc-glass-dropdown-filter);
        }

        /* Safari / iOS / Firefox: niente rifrazione, si compensa con un po' più di blur e saturazione */
        .tsc-glass-bar[data-glass="off"],
        .tsc-glass-dropdown[data-glass="off"] {
          --glass-backdrop: blur(12px) brightness(1.1) contrast(0.92) saturate(1.45);
        }

        /* Pulsante menu mobile: dentro la pillola resta solo l'icona (come BYD) */
        .tsc-glass-btn {
          background: transparent;
          box-shadow: none;
          -webkit-backdrop-filter: none;
          backdrop-filter: none;
          border-color: transparent;
          border-radius: 999px;
        }
      `}</style>

      {/* 1. SFONDO DELLA NAVBAR (SEPARATO) */}
      <div
        ref={barRef}
        data-glass={glassMode}
        className={clsx(
          "absolute top-0 left-0 w-full -z-10",
          "h-[calc(5rem+env(safe-area-inset-top))]",
          "tsc-glass-bar",
          isLunaPage && "tsc-glass-bar--luna"
        )}
      />

      {/* 2. CONTENUTO DELLA NAVBAR (Logo e Pulsanti) */}
      <div className="mx-auto max-w-7xl px-8 relative z-10">
        <div className="flex h-20 justify-between items-center">
          {/* LOGO SECTION */}
          <div className="flex-shrink-0 flex items-center">
            <Link href="/" className="flex items-center gap-3 group">
              <div className="relative h-10 w-10 md:h-12 md:w-12 transition-transform group-hover:scale-105">
                <Image
                  src={isLunaPage ? "/icons/logo-navbar-luna-page.svg" : "/icons/logo-navbar.svg"}
                  alt="Logo TSC"
                  fill
                  className="object-contain"
                />
              </div>

              {/* Testo: solo sul sito TSC. Sulla pagina Luna resta solo il logo */}
              {!isLunaPage && (
                <div className="flex flex-col leading-none">
                  <span className="font-bold text-[10px] md:text-xs uppercase tracking-wide transition-colors text-brand-dark group-hover:text-brand-blue">
                    Tabacchi San Clemente
                  </span>
                  <span className="font-serif italic text-sm md:text-base transition-colors text-brand-coffee">
                    Caffè
                  </span>
                </div>
              )}
            </Link>

            {/* LOGO LUNA EVENTS */}
            {isLunaPage && (
              <div className="flex items-center ml-4 animate-in fade-in slide-in-from-left-4 duration-700">
                <span aria-hidden="true" className="mr-4 h-8 w-px bg-[#E8E1D9]" />
                <Image
                  src="/icons/logo_luna_prev.png"
                  alt="Luna Events"
                  width={0}
                  height={0}
                  sizes="(min-width: 768px) 240px, 180px"
                  className="h-12 md:h-14 w-auto max-w-[45vw] md:max-w-none object-contain"
                />
              </div>
            )}
          </div>

          {/* DESKTOP MENU */}
          <div className="hidden md:flex md:items-center md:space-x-8">
            {navLinks.map((link) => (
              <Link
                key={link.name}
                href={link.href}
                className={clsx(
                  "text-sm font-bold transition-colors",
                  isLunaPage
                    ? "text-slate-700 hover:text-[#7A0018]"
                    : "text-slate-800 hover:text-brand-cyan"
                )}
              >
                {link.name}
              </Link>
            ))}

            {isLunaPage ? (
              <a
                href="#contact"
                className="inline-flex items-center gap-2 bg-[#7A0018] text-white px-5 py-2.5 rounded-full text-sm font-bold shadow-lg hover:bg-[#5C0012] transition-all transform hover:-translate-y-0.5"
              >
                <Send size={16} strokeWidth={2.5} /> Richiedi Preventivo
              </a>
            ) : (
              <Link
                href="/prenota-colazione"
                className="inline-flex items-center gap-2 bg-brand-coffee text-white px-5 py-2.5 rounded-xl text-sm font-bold shadow-lg hover:bg-amber-900 transition-all transform hover:-translate-y-0.5"
              >
                <Coffee size={18} /> Prenota Colazione
              </Link>
            )}
          </div>

          {/* MOBILE MENU BUTTON */}
          <div className="flex items-center md:hidden">
            <button
              onClick={() => setIsOpen(!isOpen)}
              className={clsx(
                "p-2 rounded-xl transition-colors border relative z-20 tsc-glass-btn",
                isLunaPage
                  ? "text-slate-800 hover:text-[#7A0018] border-[#E8E1D9]/80"
                  : "text-slate-800 hover:text-brand-cyan border-white/50"
              )}
            >
              {isOpen ? <X size={26} /> : <Menu size={26} />}
            </button>
          </div>
        </div>
      </div>

      {/* 3. MOBILE MENU DROP */}
      {isOpen && (
        <div className="absolute top-full left-0 w-full mt-0 px-4 animate-in slide-in-from-top-4 duration-300 z-50">
          <div
            ref={dropRef}
            data-glass={glassMode}
            className={clsx(
              "p-5 relative tsc-glass-dropdown",
              isLunaPage && "tsc-glass-dropdown--luna"
            )}
          >
            {/* Contenuto sopra al vetro (::before / ::after) */}
            <div className="relative z-[2] space-y-2">
              {navLinks.map((link) => (
                <Link
                  key={link.name}
                  href={link.href}
                  onClick={() => setIsOpen(false)}
                  className={clsx(
                    "block rounded-xl px-4 py-3 text-base font-bold transition-all",
                    isLunaPage
                      ? "text-slate-800 hover:bg-white/60 hover:text-[#7A0018]"
                      : "text-slate-900 hover:bg-white/50 hover:text-brand-cyan"
                  )}
                >
                  {link.name}
                </Link>
              ))}

              {/* BUTTON MOBILE */}
              {isLunaPage ? (
                <a
                  href="#contact"
                  onClick={() => setIsOpen(false)}
                  className="mt-4 flex items-center justify-center gap-2 w-full text-center rounded-full bg-[#7A0018] px-5 py-3 text-base font-bold text-white shadow-lg hover:bg-[#5C0012] hover:-translate-y-0.5 transition-all"
                >
                  <Send size={18} /> Richiedi Preventivo
                </a>
              ) : (
                <Link
                  href="/prenota-colazione"
                  onClick={() => setIsOpen(false)}
                  className="mt-4 flex items-center justify-center gap-2 w-full text-center rounded-xl bg-brand-coffee text-white px-5 py-3 text-base font-bold shadow-lg hover:bg-amber-900 hover:-translate-y-0.5 transition-all"
                >
                  <Coffee size={18} /> Prenota Colazione
                </Link>
              )}
            </div>
          </div>
        </div>
      )}
    </nav>
  );
}