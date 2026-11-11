
"use client";

import { useState } from "react";

export default function Home() {
  const [mode, setMode] = useState<"campaign" | "online" | null>(null);

  return (
    <main className="min-h-screen bg-[#090d16] text-white">
      <header className="flex items-center justify-between border-b border-white/10 px-6 py-5 md:px-12">
        <div>
          <div className="text-xl font-black tracking-wider">
            SBL <span className="text-orange-500">MANAGER</span>
          </div>
          <div className="text-[10px] tracking-[0.3em] text-gray-500">
            BASKETBALL MANAGEMENT
          </div>
        </div>

        <div className="rounded-full border border-white/10 px-4 py-2 text-xs text-gray-400">
          SEASON 2026 / 2027
        </div>
      </header>

      <section className="mx-auto max-w-6xl px-6 py-16 md:px-12 md:py-24">
        <div className="mb-4 text-sm font-bold tracking-[0.3em] text-orange-500">
          YOUR CLUB. YOUR LEGACY.
        </div>

        <h1 className="max-w-3xl text-5xl font-black leading-tight md:text-7xl">
          VYBUDUJ SVOJU
          <span className="block text-orange-500">BASKETBALOVÚ</span>
          DYNASTIU.
        </h1>

        <p className="mt-6 max-w-xl text-lg leading-relaxed text-gray-400">
          Prevezmi kontrolu nad klubom slovenskej basketbalovej ligy.
          Rozhoduj o hráčoch, financiách, taktike a budúcnosti svojho tímu.
        </p>

        <div className="mt-14">
          <div className="mb-5 text-sm font-bold tracking-widest text-gray-400">
            VYBER SI HERNÝ REŽIM
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            <button
              onClick={() => setMode("campaign")}
              className={`rounded-2xl border p-7 text-left transition ${
                mode === "campaign"
                  ? "border-orange-500 bg-orange-500/10"
                  : "border-white/10 bg-white/[0.03] hover:border-orange-500/50"
              }`}
            >
              <div className="text-3xl">🏆</div>
              <h2 className="mt-5 text-2xl font-black">KAMPAŇ</h2>
              <p className="mt-3 leading-relaxed text-gray-400">
                Buduj svoj klub, rozvíjaj hráčov a bojuj proti AI manažérom.
                Vytvor vlastnú klubovú históriu.
              </p>
              <div className="mt-6 text-sm font-bold text-orange-500">
                {mode === "campaign" ? "VYBRANÉ ✓" : "VYBRAŤ KAMPAŇ →"}
              </div>
            </button>

            <button
              onClick={() => setMode("online")}
              className={`rounded-2xl border p-7 text-left transition ${
                mode === "online"
                  ? "border-orange-500 bg-orange-500/10"
                  : "border-white/10 bg-white/[0.03] hover:border-orange-500/50"
              }`}
            >
              <div className="text-3xl">🌐</div>
              <h2 className="mt-5 text-2xl font-black">ONLINE</h2>
              <p className="mt-3 leading-relaxed text-gray-400">
                Súťaž proti skutočným manažérom. Každý manažér má
                vlastný klub, rozpočet a kariéru.
              </p>
              <div className="mt-6 text-sm font-bold text-orange-500">
                {mode === "online" ? "VYBRANÉ ✓" : "VYBRAŤ ONLINE →"}
              </div>
            </button>
          </div>

          <button
            disabled={!mode}
            onClick={() => alert(
              mode === "campaign"
                ? "Vybral si režim Kampaň!"
                : "Vybral si režim Online!"
            )}
            className="mt-8 w-full rounded-xl bg-orange-500 px-8 py-4 font-black tracking-widest text-black transition hover:bg-orange-400 disabled:cursor-not-allowed disabled:opacity-30 md:w-auto"
          >
            POKRAČOVAŤ →
          </button>
        </div>
      </section>

      <footer className="border-t border-white/10 px-6 py-6 text-center text-xs text-gray-600">
        SBL BASKETBALL MANAGER · UNOFFICIAL FAN PROJECT
      </footer>
    </main>
  );
}
