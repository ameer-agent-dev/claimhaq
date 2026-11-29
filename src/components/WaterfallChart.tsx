import { useState } from "react";
import type { ClaimHaqPacketState } from "../lib/insuranceRules";

interface WaterfallChartProps {
  waterfall: ClaimHaqPacketState["waterfall"];
}

export function WaterfallChart({ waterfall }: WaterfallChartProps) {
  const [compareMode, setCompareMode] = useState<"ENTITLEMENT" | "UNCHALLENGED">(
    "ENTITLEMENT"
  );

  const maxVal = Math.max(1, waterfall.workshopTotalPKR);
  const pct = (v: number) => Math.max(2, Math.round((v / maxVal) * 100));

  const bars = [
    {
      label: "Workshop Estimate",
      value: waterfall.workshopTotalPKR,
      color: "bg-slate-800",
      textColor: "text-slate-900",
    },
    {
      label: "Lawful Policy Depreciation",
      value: waterfall.lawfulDepreciationPKR,
      color: "bg-slate-400",
      textColor: "text-slate-700",
    },
    ...(waterfall.averageClauseAdjustmentPKR > 0
      ? [
          {
            label: "Average Clause (Under-Insurance)",
            value: waterfall.averageClauseAdjustmentPKR,
            color: "bg-amber-500",
            textColor: "text-amber-800",
          },
        ]
      : []),
    {
      label: "Policy-Inconsistent Overcut",
      value: waterfall.disputedOvercutPKR,
      color: "bg-red-600",
      textColor: "text-red-700",
    },
    {
      label:
        compareMode === "ENTITLEMENT"
          ? "ClaimHaq Policy Entitlement"
          : "Unchallenged Surveyor Offer",
      value:
        compareMode === "ENTITLEMENT"
          ? waterfall.policyEntitlementPKR
          : waterfall.surveyorOfferPKR,
      color: compareMode === "ENTITLEMENT" ? "bg-emerald-600" : "bg-amber-600",
      textColor:
        compareMode === "ENTITLEMENT" ? "text-emerald-800" : "text-amber-800",
    },
  ];

  return (
    <section
      aria-label="Surveyor Cut Waterfall Chart"
      className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900">
            Surveyor Cut Waterfall
          </h3>
          <p className="text-xs text-slate-600">
            Lawful statutory tax (PKR{" "}
            <span className="tabular-nums font-medium">
              {waterfall.lawfulStatutoryTaxPKR.toLocaleString("en-PK")}
            </span>
            ) is isolated separately.
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setCompareMode("UNCHALLENGED")}
            className={`rounded-md px-2.5 py-1 font-medium cursor-pointer ${
              compareMode === "UNCHALLENGED"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600"
            }`}
          >
            Unchallenged Offer
          </button>
          <button
            type="button"
            onClick={() => setCompareMode("ENTITLEMENT")}
            className={`rounded-md px-2.5 py-1 font-medium cursor-pointer ${
              compareMode === "ENTITLEMENT"
                ? "bg-emerald-700 text-white shadow-xs"
                : "text-slate-600"
            }`}
          >
            ClaimHaq Entitlement (+PKR{" "}
            {waterfall.disputedOvercutPKR.toLocaleString("en-PK")})
          </button>
        </div>
      </div>

      <div className="space-y-2.5 tabular-nums">
        {bars.map((bar) => (
          <div key={bar.label} className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="font-medium text-slate-700">{bar.label}</span>
              <span className={`font-bold ${bar.textColor}`}>
                PKR {bar.value.toLocaleString("en-PK")}
              </span>
            </div>
            <div className="h-3 w-full rounded-full bg-slate-100 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${bar.color}`}
                style={{ width: `${pct(bar.value)}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
