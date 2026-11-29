import { ShieldCheck, Cpu, Scale, MessageSquareWarning, CheckCircle2 } from "lucide-react";
import type { AgentTraceSnapshot } from "../lib/agentOrchestrator";

interface AgentTraceBarProps {
  trace: AgentTraceSnapshot;
}

const STAGES = [
  { key: "STAGE_1_EXTRACT", label: "1. Extract", icon: Cpu },
  { key: "STAGE_2_AUDIT", label: "2. Policy Audit", icon: Scale },
  { key: "STAGE_3_CRITIQUE", label: "3. Surveyor Sim", icon: MessageSquareWarning },
  { key: "READY_FOR_APPROVAL", label: "4. Human Gate", icon: CheckCircle2 },
] as const;

export function AgentTraceBar({ trace }: AgentTraceBarProps) {
  const activeIdx = STAGES.findIndex((s) => s.key === trace.stage);

  return (
    <section
      aria-label="Agent pipeline progress"
      className="no-print rounded-xl border border-slate-200 bg-white p-3 shadow-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
          <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
          <span>3-Stage Agent Pipeline</span>
          {trace.redactionCount > 0 && (
            <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
              {trace.redactionCount} PII masked locally
            </span>
          )}
        </div>
        {trace.demoMode && (
          <span
            data-testid="demo-mode-badge"
            className="inline-flex items-center rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[11px] font-medium text-amber-800"
          >
            Demo Mode (Offline-Safe)
          </span>
        )}
      </div>

      <ol className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {STAGES.map((stage, idx) => {
          const Icon = stage.icon;
          const isComplete = activeIdx > idx || trace.stage === "READY_FOR_APPROVAL";
          const isCurrent = activeIdx === idx;
          return (
            <li
              key={stage.key}
              className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                isCurrent
                  ? "border-emerald-600 bg-emerald-50 text-emerald-900"
                  : isComplete
                  ? "border-emerald-200 bg-emerald-50/50 text-emerald-800"
                  : "border-slate-200 bg-slate-50 text-slate-500"
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{stage.label}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
