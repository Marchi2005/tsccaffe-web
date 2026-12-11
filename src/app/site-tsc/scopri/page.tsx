"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  Instagram,
  Facebook,
  Sparkles,
  MapPin,
  Coffee,
  X,
  ChevronDown,
} from "lucide-react";

type BrandId = "luna" | "tsc";

const ADDRESS = encodeURIComponent("Via Galatina 95, Caserta, San Clemente (CE)");
const GOOGLE_MAPS_DIR_URL = `https://www.google.com/maps/dir/?api=1&destination=${ADDRESS}`;
const APPLE_MAPS_DIR_URL = `https://maps.apple.com/?daddr=${ADDRESS}`;

const TikTokIcon = ({ size = 16 }: { size?: number }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M9 12a4 4 0 1 0 4 4V4a5 5 0 0 0 5 5" />
  </svg>
);

const PARTNERS = [
  { src: "/icons/illy.svg", alt: "Illy", w: 68, h: 28 },
  { src: "/icons/iqos-complete.svg", alt: "IQOS", w: 68, h: 28 },
  { src: "/icons/glo-logo.svg", alt: "GLO", w: 68, h: 28 },
];

const LUNA_SOCIALS = [
  { label: "Instagram", href: "https://instagram.com/lunaevents.it", icon: "ig" },
  { label: "TikTok", href: "https://tiktok.com/@lunaevents.it", icon: "tt" },
  { label: "Facebook", href: "https://facebook.com/lunaevents.it", icon: "fb" },
] as const;

const TSC_SOCIALS = [
  { label: "Instagram", href: "https://instagram.com/tsccaffe", icon: "ig" },
  { label: "TikTok", href: "https://www.tiktok.com/@tsccaffe", icon: "tt" },
  { label: "Facebook", href: "https://facebook.com/tsccaffe", icon: "fb" },
] as const;

function SocialLinks({
  items,
  handle,
  accentClass,
}: {
  items: readonly { label: string; href: string; icon: "ig" | "tt" | "fb" }[];
  handle: string;
  accentClass: string;
}) {
  return (
    <div className="flex flex-wrap items-center justify-center md:justify-start gap-2 mt-5">
      {items.map((item) => (
        <a
          key={item.label}
          href={item.href}
          target="_blank"
          rel="noreferrer"
          onClick={(e) => e.stopPropagation()}
          className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-semibold border border-slate-200/80 bg-white/90 text-slate-700 transition-colors active:scale-95 ${accentClass}`}
          aria-label={`${item.label} ${handle}`}
        >
          {item.icon === "ig" && <Instagram size={14} />}
          {item.icon === "tt" && <TikTokIcon size={14} />}
          {item.icon === "fb" && <Facebook size={14} />}
          <span>{item.label}</span>
        </a>
      ))}
    </div>
  );
}

export default function ScopriPage() {
  const [activeBrand, setActiveBrand] = useState<BrandId | null>(null);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    const ua = navigator.userAgent;
    const detectedIOS =
      /iPad|iPhone|iPod/.test(ua) ||
      (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    setIsIOS(detectedIOS);
  }, []);

  const toggleBrand = (brand: BrandId) => {
    setActiveBrand((prev) => (prev === brand ? null : brand));
  };

  const handleKeyDown = (e: React.KeyboardEvent, brand: BrandId) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      toggleBrand(brand);
    }
  };

  const isLunaActive = activeBrand === "luna";
  const isTscActive = activeBrand === "tsc";

  return (
    <main className="w-full h-[100dvh] overflow-hidden flex flex-col md:flex-row bg-slate-100 font-sans">
      <style>{`
        @keyframes panelFadeUp {
          from {
            opacity: 0;
            transform: translate3d(0, 12px, 0);
          }
          to {
            opacity: 1;
            transform: translate3d(0, 0, 0);
          }
        }
        .animate-panel-in {
          animation: panelFadeUp 360ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }
      `}</style>

      {/* ====================================================================
          1. LUNA EVENTS
         ==================================================================== */}
      <section
        role="button"
        tabIndex={0}
        aria-expanded={isLunaActive}
        onClick={() => toggleBrand("luna")}
        onKeyDown={(e) => handleKeyDown(e, "luna")}
        className={`relative flex flex-col cursor-pointer border-b md:border-b-0 md:border-r border-[#E8E1D9] outline-none transition-[flex-grow,background-color,opacity] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-[flex-grow]
          ${
            isLunaActive
              ? "flex-[5.5_1_0%] md:flex-[3.5_1_0%] bg-[#FAF8F5] overflow-y-auto overscroll-contain"
              : isTscActive
              ? "flex-[1_1_0%] bg-[#F4EFE6] opacity-75 hover:opacity-100 overflow-hidden"
              : "flex-[1_1_0%] bg-[#FAF8F5] overflow-hidden"
          }`}
      >
        {/* Luce soffusa in puro CSS (zero blur GPU) */}
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none z-0"
          style={{
            background:
              "radial-gradient(circle at 0% 0%, rgba(122,0,24,0.08) 0%, transparent 52%), radial-gradient(circle at 100% 100%, rgba(212,175,55,0.16) 0%, transparent 50%)",
          }}
        />

        {/* STATO COLLASSATO SU MOBILE (quando TSC è aperto) */}
        {isTscActive ? (
          <div className="relative z-20 flex md:flex-col items-center justify-between md:justify-center gap-3 h-full px-5 md:p-8">
            <div className="relative w-32 md:w-44 h-10 md:h-14 shrink-0">
              <Image
                src="/icons/logo_luna.png"
                alt="Logo Luna Events"
                fill
                sizes="(max-width: 768px) 140px, 180px"
                className="object-contain object-left md:object-center"
              />
            </div>
            <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[#7A0018]">
              Scopri <ChevronDown size={14} className="md:-rotate-90" />
            </span>
          </div>
        ) : (
          <div className="relative z-20 flex flex-col justify-between min-h-full p-5 sm:p-8 md:p-12">
            {/* Header / Badge */}
            <div className="flex items-center justify-between gap-2 pt-1 md:pt-8">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-[#7A0018]/20 bg-white/90 shadow-xs">
                <Sparkles size={13} className="text-[#7A0018] shrink-0" />
                <span className="text-[10px] sm:text-xs font-extrabold uppercase tracking-widest text-[#7A0018] whitespace-nowrap">
                  Apecar &amp; Events
                </span>
              </div>

              {isLunaActive && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setActiveBrand(null);
                  }}
                  aria-label="Chiudi scheda Luna Events"
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 bg-white border border-slate-200 px-3.5 py-2 rounded-full shadow-xs active:scale-95 transition-transform"
                >
                  <X size={14} /> Chiudi
                </button>
              )}
            </div>

            {/* Corpo centrale */}
            <div
              className={`my-auto py-4 w-full max-w-lg mx-auto ${
                isLunaActive ? "text-center md:text-left md:mx-0" : "text-center"
              }`}
            >
              <div
                className={`relative mx-auto transition-transform duration-500 ease-out ${
                  isLunaActive
                    ? "w-48 sm:w-64 md:w-80 h-14 sm:h-20 md:h-24 md:mx-0"
                    : "w-44 sm:w-60 md:w-72 h-14 sm:h-16 md:h-20"
                }`}
              >
                <Image
                  src="/icons/logo_luna.png"
                  alt="Logo Luna Events"
                  fill
                  sizes="(max-width: 768px) 220px, 340px"
                  className="object-contain"
                  priority
                />
              </div>

              <p className="text-slate-700 text-sm sm:text-base font-medium mt-3 leading-snug">
                L&apos;eleganza incontra la magia. Un&apos;esperienza esclusiva per i tuoi eventi.
              </p>

              {/* Contenuto espanso */}
              {isLunaActive && (
                <div className="animate-panel-in mt-5 p-4 sm:p-5 md:p-0 rounded-2xl md:rounded-none bg-white/85 md:bg-transparent border border-[#E8E1D9] md:border-0 shadow-xs md:shadow-none">
                  <p className="text-slate-600 text-xs sm:text-sm leading-relaxed mb-5 max-w-md mx-auto md:mx-0">
                    Cocktail bar itinerante su Apecar vintage, catering scenografico e servizio beverage su misura per matrimoni, feste private ed eventi aziendali.
                  </p>

                  <div className="flex flex-col sm:flex-row items-center justify-center md:justify-start gap-3">
                    <Link
                      href="/site-luna"
                      onClick={(e) => e.stopPropagation()}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-[#7A0018] hover:bg-[#5C0012] text-white font-bold text-sm uppercase tracking-wider px-6 py-3.5 rounded-xl shadow-sm active:scale-[0.98] transition-transform"
                    >
                      Scopri di più <ArrowRight size={16} />
                    </Link>
                  </div>

                  <SocialLinks
                    items={LUNA_SOCIALS}
                    handle="@lunaevents.it"
                    accentClass="hover:text-[#7A0018] hover:border-[#7A0018]/30"
                  />
                </div>
              )}
            </div>

            {/* Hint iniziale */}
            {!activeBrand && (
              <div className="text-center md:text-left text-[11px] text-[#7A0018] font-bold uppercase tracking-widest">
                Tocca per scoprire
              </div>
            )}
          </div>
        )}

        {/* Apecar decorativa: animata solo con transform/opacity */}
        <div
          aria-hidden="true"
          className={`absolute bottom-0 right-0 pointer-events-none z-10 w-44 h-44 sm:w-64 sm:h-64 md:w-96 md:h-96 transition-[transform,opacity] duration-700 ease-out will-change-transform ${
            isLunaActive
              ? "opacity-20 md:opacity-100 translate-x-4 translate-y-4 scale-100"
              : "opacity-10 translate-x-10 translate-y-10 scale-75"
          }`}
        >
          <Image
            src="/images/apecar.png"
            alt=""
            fill
            sizes="(max-width: 768px) 180px, 384px"
            className="object-contain object-bottom"
            loading="lazy"
          />
        </div>
      </section>

      {/* ====================================================================
          2. TABACCHI SAN CLEMENTE CAFFÈ
         ==================================================================== */}
      <section
        role="button"
        tabIndex={0}
        aria-expanded={isTscActive}
        onClick={() => toggleBrand("tsc")}
        onKeyDown={(e) => handleKeyDown(e, "tsc")}
        className={`relative flex flex-col cursor-pointer outline-none transition-[flex-grow,background-color,opacity] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-[flex-grow]
          ${
            isTscActive
              ? "flex-[5.5_1_0%] md:flex-[3.5_1_0%] bg-white overflow-y-auto overscroll-contain"
              : isLunaActive
              ? "flex-[1_1_0%] bg-slate-100 opacity-75 hover:opacity-100 overflow-hidden"
              : "flex-[1_1_0%] bg-slate-50 overflow-hidden"
          }`}
      >
        {/* Luce soffusa in puro CSS */}
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none z-0"
          style={{
            background:
              "radial-gradient(circle at 100% 0%, rgba(6,182,212,0.11) 0%, transparent 50%), radial-gradient(circle at 0% 100%, rgba(120,53,15,0.06) 0%, transparent 50%)",
          }}
        />

        {/* Linee geometriche animate solo su GPU (scaleX / scaleY) */}
        <div
          aria-hidden="true"
          className={`absolute inset-0 pointer-events-none z-10 transition-opacity duration-500 ${
            isTscActive ? "opacity-100" : "opacity-0"
          }`}
        >
          <div
            className={`absolute top-8 md:top-24 left-0 w-16 md:w-40 h-[3px] bg-cyan-500 origin-left transition-transform duration-700 delay-100 ${
              isTscActive ? "scale-x-100" : "scale-x-0"
            }`}
          />
          <div
            className={`absolute top-0 left-5 md:left-24 w-[3px] h-16 md:h-40 bg-[#E3000F] origin-top transition-transform duration-700 delay-150 ${
              isTscActive ? "scale-y-100" : "scale-y-0"
            }`}
          />
          <div
            className={`absolute bottom-8 md:bottom-24 right-0 w-20 md:w-52 h-[3px] bg-[#003B73] origin-right transition-transform duration-700 delay-200 ${
              isTscActive ? "scale-x-100" : "scale-x-0"
            }`}
          />
          <div
            className={`absolute bottom-0 right-6 md:right-36 w-[3px] h-20 md:h-52 bg-[#4A2E1B] origin-bottom transition-transform duration-700 delay-300 ${
              isTscActive ? "scale-y-100" : "scale-y-0"
            }`}
          />
        </div>

        {/* Partner in cascata (solo desktop) */}
        <div
          className={`hidden md:flex flex-col gap-3.5 absolute top-24 right-8 z-20 ${
            isTscActive ? "" : "pointer-events-none"
          }`}
        >
          {PARTNERS.map((p, i) => (
            <div
              key={p.alt}
              className={`bg-white/95 border border-slate-200 rounded-xl shadow-sm px-4 py-2.5 flex items-center justify-center transition-[transform,opacity] duration-500 ease-out ${
                isTscActive ? "translate-y-0 opacity-100" : "-translate-y-4 opacity-0"
              }`}
              style={{
                marginLeft: `${i * 18}px`,
                transitionDelay: isTscActive ? `${150 + i * 100}ms` : "0ms",
              }}
            >
              <Image src={p.src} alt={p.alt} width={p.w} height={p.h} className="object-contain" />
            </div>
          ))}
        </div>

        {/* STATO COLLASSATO SU MOBILE (quando Luna è aperto) */}
        {isLunaActive ? (
          <div className="relative z-20 flex md:flex-col items-center justify-between md:justify-center gap-3 h-full px-5 md:p-8">
            <div className="relative w-36 md:w-48 h-10 md:h-14 shrink-0">
              <Image
                src="/icons/logo.svg"
                alt="Tabacchi San Clemente Caffè Logo"
                fill
                sizes="(max-width: 768px) 150px, 200px"
                className="object-contain object-left md:object-center"
              />
            </div>
            <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-slate-700">
              Scopri <ChevronDown size={14} className="rotate-180 md:-rotate-90" />
            </span>
          </div>
        ) : (
          <div className="relative z-20 flex flex-col justify-between min-h-full p-5 sm:p-8 md:p-12">
            {/* Header / Badge */}
            <div className="flex items-center justify-between gap-2 pt-1 md:pt-8">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-slate-200 bg-white/95 shadow-xs">
                <Coffee size={13} className="text-amber-800 shrink-0" />
                <span className="text-[10px] sm:text-xs font-extrabold uppercase tracking-widest text-slate-800 whitespace-nowrap">
                  San Clemente (CE)
                </span>
              </div>

              {isTscActive && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setActiveBrand(null);
                  }}
                  aria-label="Chiudi scheda Tabacchi San Clemente Caffè"
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 bg-slate-100 border border-slate-200 px-3.5 py-2 rounded-full shadow-xs active:scale-95 transition-transform"
                >
                  <X size={14} /> Chiudi
                </button>
              )}
            </div>

            {/* Corpo centrale */}
            <div
              className={`my-auto py-4 w-full max-w-lg mx-auto ${
                isTscActive ? "text-center md:text-left md:mx-0 md:max-w-md lg:max-w-lg" : "text-center"
              }`}
            >
              <div
                className={`relative mx-auto transition-transform duration-500 ease-out ${
                  isTscActive
                    ? "w-52 sm:w-64 md:w-80 h-16 sm:h-20 md:h-24 md:mx-0"
                    : "w-48 sm:w-60 md:w-72 h-16 sm:h-20"
                }`}
              >
                <Image
                  src="/icons/logo.svg"
                  alt="Tabacchi San Clemente Caffè Logo"
                  fill
                  sizes="(max-width: 768px) 220px, 340px"
                  className="object-contain"
                  priority
                />
              </div>

              <p className="text-slate-800 text-sm sm:text-base font-semibold mt-3">
                Il buongiorno inizia da Noi.
              </p>

              {/* Contenuto espanso */}
              {isTscActive && (
                <div className="animate-panel-in mt-5 p-4 sm:p-5 md:p-0 rounded-2xl md:rounded-none bg-slate-50/90 md:bg-transparent border border-slate-200/80 md:border-0 shadow-xs md:shadow-none">
                  <p className="text-slate-600 text-xs sm:text-sm leading-relaxed mb-4 max-w-md mx-auto md:mx-0">
                    La tua pausa quotidiana a San Clemente. Colazioni artigianali, aperitivi, articoli da regalo, tabacchi e tutti i tuoi servizi di ricarica e bollettini in un unico posto.
                  </p>

                  {/* Indirizzo cliccabile: apre indicazioni Apple Maps su iOS e Google Maps su Android/PC */}
                  <a
                    href={isIOS ? APPLE_MAPS_DIR_URL : GOOGLE_MAPS_DIR_URL}
                    target={isIOS ? undefined : "_blank"}
                    rel={isIOS ? undefined : "noreferrer"}
                    onClick={(e) => e.stopPropagation()}
                    aria-label="Ottieni indicazioni per Via Galatina 95, San Clemente, (CE)"
                    className="inline-flex items-center gap-2 text-xs text-slate-700 font-medium mb-4 bg-white border border-slate-200 px-3 py-2 rounded-lg hover:border-cyan-500 transition-colors max-w-full"
                  >
                    <MapPin size={14} className="text-cyan-600 shrink-0" />
                    <span className="truncate">Via Galatina N° 95, San Clemente (CE)</span>
                  </a>

                  {/* Partner mobile in linea */}
                  <div className="flex md:hidden flex-wrap items-center justify-center gap-2 mb-5">
                    {PARTNERS.map((p) => (
                      <div
                        key={p.alt}
                        className="bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 flex items-center justify-center"
                      >
                        <Image
                          src={p.src}
                          alt={p.alt}
                          width={p.w}
                          height={p.h}
                          className="object-contain h-5 w-auto"
                        />
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-col sm:flex-row items-center justify-center md:justify-start gap-3">
                    <Link
                      href="/site-tsc"
                      onClick={(e) => e.stopPropagation()}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm uppercase tracking-wider px-6 py-3.5 rounded-xl shadow-sm active:scale-[0.98] transition-transform"
                    >
                      Entra nel Sito <ArrowRight size={16} />
                    </Link>
                  </div>

                  <SocialLinks
                    items={TSC_SOCIALS}
                    handle="@tsccaffe"
                    accentClass="hover:text-cyan-700 hover:border-cyan-500/40"
                  />
                </div>
              )}
            </div>

            {/* Hint iniziale */}
            {!activeBrand && (
              <div className="text-center md:text-left text-[11px] text-slate-500 font-bold uppercase tracking-widest">
                Tocca per scoprire
              </div>
            )}
          </div>
        )}
      </section>
    </main>
  );
}