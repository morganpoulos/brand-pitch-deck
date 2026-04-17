"use client";

import { useState } from "react";
import type { FinalResult } from "@/types/generation";

type View = "flow" | "brief";

function safeHostname(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

function normalizeUrl(url: string): string {
  if (!url) return "";
  if (/^https?:\/\//i.test(url)) return url;
  return `https://${url}`;
}

export default function Home() {
  const [pitchedBrand, setPitchedBrand] = useState("");
  const [pitchedBrandUrl, setPitchedBrandUrl] = useState("");
  const [result, setResult] = useState<FinalResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeView, setActiveView] = useState<View>("flow");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!pitchedBrand.trim()) return;

    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const res = await fetch("/api/generate-pitch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pitchedBrand: pitchedBrand.trim(),
          pitchedBrandUrl: normalizeUrl(pitchedBrandUrl.trim()) || undefined,
        }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error ?? "Something went wrong");
      }

      const data: FinalResult = await res.json();
      setResult(data);
      setActiveView("flow");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex-1 flex flex-col">
      {/* Header */}
      <header className="border-b border-blue-100/60 bg-white/80 backdrop-blur-md shadow-sm">
        <div className="mx-auto max-w-7xl px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <img
              src="/gimme-logo.svg"
              alt="Gimme"
              className="h-9 w-9 rounded-xl shadow-sm"
            />
            <div className="h-6 w-px bg-gray-200" />
            <h1 className="text-[15px] font-bold tracking-tight text-gray-900">
              Pitch Generator
            </h1>
          </div>
          {result && !loading && (
            <div className="flex gap-1 rounded-full bg-blue-50 p-1 border border-blue-100">
              <ViewToggle
                active={activeView === "flow"}
                onClick={() => setActiveView("flow")}
                label="Flow Preview"
              />
              <ViewToggle
                active={activeView === "brief"}
                onClick={() => setActiveView("brief")}
                label="Rec Brief"
              />
            </div>
          )}
        </div>
      </header>

      {/* Form */}
      <div className="mx-auto w-full max-w-3xl px-6 py-8">
        <form onSubmit={handleSubmit} className="flex gap-3">
          <input
            type="text"
            value={pitchedBrand}
            onChange={(e) => setPitchedBrand(e.target.value)}
            placeholder="Brand name (e.g. MoonBrew)"
            className="flex-1 rounded-full border border-blue-200 bg-white px-5 py-3 text-sm text-gray-900 placeholder:text-gray-400 shadow-sm focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          />
          <input
            type="text"
            value={pitchedBrandUrl}
            onChange={(e) => setPitchedBrandUrl(e.target.value)}
            placeholder="Website URL (optional)"
            className="w-64 rounded-full border border-blue-200 bg-white px-5 py-3 text-sm text-gray-900 placeholder:text-gray-400 shadow-sm focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          />
          <button
            type="submit"
            disabled={loading || !pitchedBrand.trim()}
            className="rounded-full bg-[#007BFF] px-7 py-3 text-sm font-semibold text-white shadow-md shadow-blue-500/20 transition-all hover:bg-[#0069d9] hover:shadow-lg hover:shadow-blue-500/30 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {loading ? "Generating…" : "Generate Pitch"}
          </button>
        </form>
      </div>

      {error && (
        <div className="mx-auto w-full max-w-3xl px-6">
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        </div>
      )}

      {loading && <LoadingState />}

      {result && !loading && (
        <>
          {activeView === "flow" && <FlowDiagram result={result} />}
          {activeView === "brief" && (
            <div className="mx-auto w-full max-w-4xl px-6 pb-12">
              <BriefPanel brief={result.brief} />
            </div>
          )}
        </>
      )}
    </main>
  );
}

/* ── View toggle ──────────────────────────────────────────── */

function ViewToggle({
  active,
  onClick,
  label,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      onClick={onClick}
      className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-all ${
        active
          ? "bg-[#007BFF] text-white shadow-sm"
          : "text-gray-500 hover:text-gray-700"
      }`}
    >
      {label}
    </button>
  );
}

/* ── Loading state ─────────────────────────────────────────── */

function LoadingState() {
  const stages = [
    { label: "Scraping brand website", icon: "🔍" },
    { label: "Matching to brand bank", icon: "🔗" },
    { label: "Researching customer problems", icon: "🧠" },
    { label: "Generating recommendation brief", icon: "📋" },
    { label: "Writing copy & building assets", icon: "✍️" },
    { label: "Assembling final page", icon: "🏗️" },
  ];

  return (
    <div className="mt-8 flex flex-col items-center gap-6 px-6">
      <div className="h-10 w-10 animate-spin rounded-full border-[3px] border-blue-100 border-t-[#007BFF]" />
      <div className="space-y-2.5 text-center">
        {stages.map((stage, i) => (
          <p
            key={i}
            className="flex items-center justify-center gap-2 text-sm text-gray-400 animate-pulse"
            style={{ animationDelay: `${i * 0.4}s` }}
          >
            <span>{stage.icon}</span>
            <span>{stage.label}</span>
          </p>
        ))}
      </div>
      <p className="text-xs text-gray-300 mt-2">
        This may take 30–60 seconds
      </p>
    </div>
  );
}

/* ── Flow diagram ─────────────────────────────────────────── */

function FlowDiagram({ result }: { result: FinalResult }) {
  const matchedBrand = result.research.matchedBrand.brandName;
  const pitchedBrand = result.research.pitchedBrand.brandName;
  const pitchedBrandUrl = result.pitchedBrandUrl;

  return (
    <div className="flex-1 flex flex-col">
      {/* Match bar */}
      <div className="mx-auto w-full max-w-7xl px-6 pb-4">
        <div className="flex items-center gap-2.5">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-blue-100 text-xs text-[#007BFF] font-bold">✓</span>
          <p className="text-sm text-gray-500">
            <span className="font-semibold text-gray-900">{pitchedBrand}</span>
            {" "}matched to{" "}
            <span className="font-semibold text-gray-900">{matchedBrand}</span>
            <span className="text-gray-400"> · {result.research.matchedBrand.category}</span>
          </p>
        </div>
      </div>

      {/* Flow canvas */}
      <div
        className="rounded-2xl mx-6 mb-6 overflow-hidden border border-blue-200/60"
        style={{ background: "linear-gradient(180deg, #f0f5ff 0%, #dce6f8 100%)" }}
      >
        <div className="flex flex-col items-center px-10 py-10">
          {/* Panels */}
          <div className="flex items-end justify-center gap-0 w-full">
            {/* SMS */}
            <div className="flex flex-col items-center w-[220px] shrink-0">
              <div className="mb-2.5 text-center">
                <p className="text-xs font-bold text-gray-700">SMS</p>
              </div>
              <PhoneMockup>
                <SmsBubbles sms={result.smsText} matchedBrand={matchedBrand} />
              </PhoneMockup>
            </div>

            <FlowArrow />

            {/* Landing page */}
            <div className="flex flex-col items-center w-[220px] shrink-0">
              <div className="mb-2.5 text-center">
                <p className="text-sm font-bold text-gray-900">
                  gimme<sup className="text-[7px] ml-0.5 text-[#007BFF]">+</sup> content
                </p>
                <p className="text-[9px] text-gray-400 mt-0.5">Generated landing page</p>
              </div>
              <PhoneMockup>
                <ScaledIframe html={result.landingHtml} />
              </PhoneMockup>
            </div>

            <FlowArrow />

            {/* Merchant PDP */}
            <div className="flex flex-col items-center w-[220px] shrink-0">
              <div className="mb-2.5 text-center">
                <p className="text-xs font-bold text-gray-700">Merchant PDP</p>
                <p className="text-[9px] text-gray-400 mt-0.5">
                  {pitchedBrandUrl !== "#" ? safeHostname(pitchedBrandUrl) : pitchedBrand}
                </p>
              </div>
              <PhoneMockup>
                <div className="bg-white flex flex-col items-center justify-center text-center px-5" style={{ minHeight: 340 }}>
                  <div className="w-10 h-10 rounded-lg bg-blue-50 flex items-center justify-center mb-2">
                    <span className="text-base">🛒</span>
                  </div>
                  <p className="text-xs font-semibold text-gray-900 mb-1">{pitchedBrand}</p>
                  <p className="text-[10px] text-gray-400 leading-relaxed max-w-[160px]">
                    Customer lands on product page to complete purchase
                  </p>
                </div>
              </PhoneMockup>
            </div>
          </div>

          {/* Bottom labels */}
          <div className="flex items-start justify-center gap-0 w-full mt-8">
            <div className="w-[220px] text-center shrink-0">
              <p className="text-[9px] uppercase tracking-[.15em] text-gray-400 mb-1">
                Gimme subscriber purchases at
              </p>
              <p className="text-base font-bold text-gray-900 tracking-tight">
                {matchedBrand}
              </p>
            </div>
            <div className="w-[50px] shrink-0" />
            <div className="w-[220px] text-center shrink-0">
              <p className="text-[9px] uppercase tracking-[.15em] text-gray-400 mb-0.5">
                Personalized recommendation
              </p>
              <p className="text-[10px] text-gray-400">
                (1D view, 7D click)
              </p>
            </div>
            <div className="w-[50px] shrink-0" />
            <div className="w-[220px] text-center shrink-0">
              <p className="text-[9px] uppercase tracking-[.15em] text-gray-400 mb-1">
                Verified net new customer purchase at
              </p>
              <p className="text-base font-bold text-gray-900 tracking-tight">
                {pitchedBrand}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ── Flow arrow ───────────────────────────────────────────── */

function FlowArrow() {
  return (
    <div className="flex items-center justify-center px-3 pb-8 shrink-0 self-center">
      <div className="flex items-center">
        <div className="w-8 h-px bg-gray-300" />
        <svg width="8" height="8" viewBox="0 0 8 8" className="text-gray-400 shrink-0 -ml-px">
          <path d="M1 1L4 4L1 7" stroke="currentColor" strokeWidth="1.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
    </div>
  );
}

/* ── Scaled iframe ────────────────────────────────────────── */

function ScaledIframe({ html }: { html: string }) {
  const phoneContentWidth = 216;
  const mobileWidth = 390;
  const scale = phoneContentWidth / mobileWidth;
  const visibleHeight = 340;
  const iframeHeight = Math.round(visibleHeight / scale);

  return (
    <div className="relative w-full overflow-hidden bg-white" style={{ height: visibleHeight }}>
      <iframe
        srcDoc={html}
        title="Landing page preview"
        sandbox="allow-same-origin"
        className="absolute top-0 left-0 border-0"
        style={{
          width: mobileWidth,
          height: iframeHeight,
          transform: `scale(${scale})`,
          transformOrigin: "top left",
        }}
      />
    </div>
  );
}

/* ── Phone mockup ─────────────────────────────────────────── */

function PhoneMockup({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative w-full">
      <div className="rounded-[24px] border-[3px] border-gray-800 bg-gray-900 overflow-hidden shadow-xl shadow-gray-400/30">
        <div className="flex items-center justify-between px-4 py-1.5 bg-gray-900">
          <span className="text-[9px] text-gray-400 font-medium">9:41</span>
          <div className="flex gap-1">
            <div className="w-3 h-1.5 rounded-sm bg-gray-600" />
          </div>
        </div>
        <div className="bg-white" style={{ minHeight: 340 }}>
          {children}
        </div>
        <div className="flex justify-center py-1.5 bg-white">
          <div className="w-20 h-1 rounded-full bg-gray-200" />
        </div>
      </div>
    </div>
  );
}

/* ── SMS bubbles ──────────────────────────────────────────── */

function SmsBubbles({
  sms,
  matchedBrand,
}: {
  sms: string;
  matchedBrand: string;
}) {
  const allLines = sms.split("\n");
  const linkIdx = allLines.findIndex((l) => l.includes("http") || l.includes("{{landing_url}}"));
  const rawLinkLine = linkIdx >= 0 ? allLines[linkIdx].trim() : null;
  const bodyText = allLines
    .slice(0, linkIdx >= 0 ? linkIdx : allLines.length)
    .join("\n")
    .trim();

  let ctaLabel: string | null = null;
  let linkUrl: string | null = null;
  if (rawLinkLine) {
    const urlMatch = rawLinkLine.match(/(https?:\/\/\S+|\{\{landing_url\}\})/);
    if (urlMatch) {
      linkUrl = urlMatch[1];
      ctaLabel = rawLinkLine.slice(0, urlMatch.index).replace(/:\s*$/, "").trim() || null;
    } else {
      linkUrl = rawLinkLine;
    }
  }

  return (
    <div className="px-3 py-3">
      {/* Chat header */}
      <div className="flex items-center gap-2 mb-3 px-0.5">
        <div className="w-7 h-7 rounded-full bg-[#007BFF] flex items-center justify-center shrink-0">
          <span className="text-[9px] font-bold text-white">G</span>
        </div>
        <div>
          <p className="text-[10px] font-semibold text-gray-900">Gimme</p>
        </div>
      </div>
      {/* Message bubble */}
      <div className="bg-gray-100 rounded-2xl px-3 py-2.5">
        <p className="text-[10px] font-semibold text-gray-500 mb-1">Gimme:</p>
        <p className="text-[11px] leading-[1.5] text-gray-900 whitespace-pre-wrap">
          {bodyText}
        </p>
        {linkUrl && (
          <p className="text-[11px] leading-[1.4] mt-1">
            {ctaLabel && (
              <span className="text-gray-900">{ctaLabel}: </span>
            )}
            <span className="text-[#007BFF] underline break-all">{linkUrl}</span>
          </p>
        )}
      </div>
    </div>
  );
}

/* ── Browser mockup ───────────────────────────────────────── */

function BrowserMockup({
  url,
  children,
}: {
  url: string;
  children: React.ReactNode;
}) {
  return (
    <div className="w-full rounded-lg border-2 border-blue-900/40 bg-[#111c33] overflow-hidden shadow-xl shadow-black/30">
      <div className="flex items-center gap-2 px-2.5 py-1.5 bg-[#111c33] border-b border-blue-900/30">
        <div className="flex gap-1">
          <div className="w-2 h-2 rounded-full bg-blue-800/40" />
          <div className="w-2 h-2 rounded-full bg-blue-800/40" />
          <div className="w-2 h-2 rounded-full bg-blue-800/40" />
        </div>
        <div className="flex-1 mx-1">
          <div className="rounded bg-blue-900/40 px-2 py-0.5">
            <p className="text-[8px] text-blue-300/50 text-center truncate">{url}</p>
          </div>
        </div>
      </div>
      <div className="overflow-hidden">
        {children}
      </div>
    </div>
  );
}

/* ── Rec brief panel ──────────────────────────────────────── */

function BriefPanel({ brief }: { brief: FinalResult["brief"] }) {
  return (
    <div className="space-y-5 mt-6">
      <div className="flex items-center gap-3 mb-2">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-100">
          <span className="text-sm">📋</span>
        </div>
        <div>
          <h2 className="text-lg font-bold text-gray-900">Recommendation Brief</h2>
          <p className="text-xs text-gray-400">Strategic foundation for all generated content</p>
        </div>
      </div>

      {/* Angle */}
      <div className="rounded-2xl bg-[#0c1425] p-5 text-white border border-blue-900/30">
        <p className="text-[10px] font-semibold uppercase tracking-widest text-blue-400/60 mb-1">
          Angle
        </p>
        <p className="text-xl font-bold">{brief.angle_name}</p>
        <p className="mt-2 text-sm text-blue-100/70 leading-relaxed">
          {brief.angle_explanation}
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <BriefCard label="Core Emotional Payoff" value={brief.core_emotional_payoff} icon="💛" />
        <BriefCard label="Desire Extension" value={brief.desire_extension} icon="🔗" />
        <BriefCard label="Primary Tension" value={brief.primary_tension} icon="⚡" />
        <BriefCard label="Psychological Root" value={brief.psychological_root} icon="🧠" />
      </div>

      {/* Customer problems */}
      <div className="rounded-2xl border border-red-200/60 bg-white p-5">
        <p className="text-[10px] font-semibold uppercase tracking-widest text-red-400 mb-3">
          Customer Problems (Deep Research)
        </p>
        <ul className="space-y-2">
          {brief.customer_problems.map((p, i) => (
            <li key={i} className="flex gap-2 text-sm text-red-700">
              <span className="shrink-0 text-red-300">→</span>
              <span>{p}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* How target solves */}
      <div className="rounded-2xl border border-green-200/60 bg-white p-5">
        <p className="text-[10px] font-semibold uppercase tracking-widest text-green-500 mb-2">
          How Target Brand Solves It
        </p>
        <p className="text-sm text-green-700 leading-relaxed">{brief.how_target_solves}</p>
      </div>

      <BriefList label="Core Messaging" items={brief.core_messaging} icon="💬" />
      <BriefList label="Copy Hooks" items={brief.copy_hooks} icon="🪝" />
      <BriefList label="Benefit-Driven CTAs" items={brief.benefit_driven_ctas} icon="👉" />

      <div className="grid gap-4 sm:grid-cols-2">
        <BriefCard label="Target Audience" value={brief.target_audience_insights} icon="🎯" />
        <BriefCard label="Key Differentiators" value={brief.key_differentiators} icon="⭐" />
        <BriefCard label="Emotional Appeal" value={brief.emotional_appeal} icon="❤️" />
        <BriefCard label="Identity of the Buyer" value={brief.identity_of_the_buyer} icon="🪞" />
      </div>

      <BriefList label="Objection Handling" items={brief.objection_handling} icon="🛡️" />

      <div className="rounded-2xl border border-blue-200/60 bg-blue-50/50 p-5">
        <p className="text-[10px] font-semibold uppercase tracking-widest text-[#007BFF] mb-1">
          Litmus Test
        </p>
        <p className="text-sm text-blue-800 italic leading-relaxed">{brief.litmus_test}</p>
      </div>
    </div>
  );
}

function BriefCard({
  label,
  value,
  icon,
}: {
  label: string;
  value: string;
  icon: string;
}) {
  return (
    <div className="rounded-2xl border border-blue-100/80 bg-white p-4 shadow-sm">
      <div className="flex items-center gap-2 mb-2">
        <span className="text-sm">{icon}</span>
        <p className="text-[10px] font-semibold uppercase tracking-widest text-gray-400">
          {label}
        </p>
      </div>
      <p className="text-sm text-gray-700 leading-relaxed">{value}</p>
    </div>
  );
}

function BriefList({
  label,
  items,
  icon,
}: {
  label: string;
  items: string[];
  icon: string;
}) {
  return (
    <div className="rounded-2xl border border-blue-100/80 bg-white p-5 shadow-sm">
      <div className="flex items-center gap-2 mb-3">
        <span className="text-sm">{icon}</span>
        <p className="text-[10px] font-semibold uppercase tracking-widest text-gray-400">
          {label}
        </p>
      </div>
      <ul className="space-y-2">
        {items.map((item, i) => (
          <li key={i} className="flex gap-2 text-sm text-gray-600">
            <span className="shrink-0 text-blue-300">•</span>
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
