import { useState } from "react";
import { Play, X, Sparkles } from "lucide-react";
import { CLAIM_FIXTURES, type ClaimFixture } from "../fixtures/claimFixtures";

interface JudgeWalkthroughProps {
  onLoadFixture: (fixture: ClaimFixture) => void;
}

export function JudgeWalkthrough({ onLoadFixture }: JudgeWalkthroughProps) {
  const [dismissed, setDismissed] = useState(false);
  if (dismissed) return null;

  return (
    <aside
      aria-label="2-Minute Judge Walkthrough"
      className="no-print rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-slate-800"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-emerald-700 shrink-0" />
          <h2 className="text-xs sm:text-sm font-bold text-slate-900">
            2-Minute Judge Walkthrough (Works Offline &amp; Without API Key)
          </h2>
        </div>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Dismiss judge guide"
          className="rounded p-1 text-slate-500 hover:bg-emerald-100 hover:text-slate-800 cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <p className="mt-1 text-xs text-slate-700">
        Click <strong>2022 Suzuki Swift Takaful Claim</strong> below to run Stage 1 (Extract + PII Mask) → Stage 2 (Pak-Qatar PMD Audit = <strong>PKR 118,500</strong> recoverable) → Stage 3 (Surveyor Simulator) → Human Approval Gate.
      </p>

      <div className="mt-2.5 flex flex-wrap gap-2">
        {CLAIM_FIXTURES.map((fixture, idx) => (
          <button
            key={fixture.id}
            type="button"
            data-testid={`fixture-btn-${fixture.id}`}
            onClick={() => onLoadFixture(fixture)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              idx === 0
                ? "bg-emerald-700 text-white hover:bg-emerald-800"
                : "border border-slate-300 bg-white text-slate-800 hover:bg-slate-50"
            }`}
          >
            <Play className="h-3 w-3 shrink-0" />
            <span>{fixture.label}</span>
          </button>
        ))}
      </div>
    </aside>
  );
}
