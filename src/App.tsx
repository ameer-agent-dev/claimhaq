import { useEffect, useState, useTransition, type ChangeEvent } from "react";
import {
  AlertTriangle,
  Camera,
  Clock,
  ExternalLink,
  FileText,
  HardDrive,
  Save,
  ShieldAlert,
  Trash2,
  Upload,
} from "lucide-react";
import { CLAIM_FIXTURES, type ClaimFixture } from "./fixtures/claimFixtures";
import {
  DASHCAM_SAFETY_REMINDER,
  runDeterministicClaimAudit,
  type ClaimHaqPacketState,
  type InsurerPresetId,
  type RawClaimLineItem,
  type RiderOverrideConfig,
} from "./lib/insuranceRules";
import {
  runCritiqueStage,
  runExtractStage,
  type AgentTraceSnapshot,
} from "./lib/agentOrchestrator";
import { compressThumbnail, hashFileSha256, hashTextSha256 } from "./lib/cryptoHash";
import {
  deleteClaimRecord,
  exportRecordsToJson,
  listClaimRecords,
  saveClaimRecord,
  type StoredClaimRecord,
} from "./lib/idbStore";
import { restorePII } from "./lib/piiRedactor";
import { AgentTraceBar } from "./components/AgentTraceBar";
import { ApprovalGate, type ApprovedPacket } from "./components/ApprovalGate";
import { JudgeWalkthrough } from "./components/JudgeWalkthrough";
import { PrintA4Packet } from "./components/PrintA4Packet";
import { WaterfallChart } from "./components/WaterfallChart";

export default function App() {
  const [isPending, startTransition] = useTransition();
  const [activeFixture, setActiveFixture] = useState<ClaimFixture>(
    CLAIM_FIXTURES[0]
  );
  const [rawText, setRawText] = useState<string>(
    CLAIM_FIXTURES[0].rawDocumentText
  );
  const [vehicleAgeMonths, setVehicleAgeMonths] = useState<number>(
    CLAIM_FIXTURES[0].vehicleAgeMonths
  );
  const [claimFiledDateISO, setClaimFiledDateISO] = useState<string>(
    CLAIM_FIXTURES[0].claimFiledDateISO
  );
  const [riders, setRiders] = useState<RiderOverrideConfig>(
    CLAIM_FIXTURES[0].riders
  );
  const [rawItems, setRawItems] = useState<RawClaimLineItem[]>(
    CLAIM_FIXTURES[0].items
  );
  const [flags, setFlags] = useState({
    hasSatisfactionNoteClause: CLAIM_FIXTURES[0].hasSatisfactionNoteClause,
    isLumpSumOfferWithoutBreakdown:
      CLAIM_FIXTURES[0].isLumpSumOfferWithoutBreakdown,
    hasLateIntimationDenial: CLAIM_FIXTURES[0].hasLateIntimationDenial,
  });

  const [tokenMap, setTokenMap] = useState<Record<string, string>>({});
  const [evidenceSha256, setEvidenceSha256] = useState<string>("");
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [thumbnailDataUrl, setThumbnailDataUrl] = useState<string>("");
  const [savedCases, setSavedCases] = useState<StoredClaimRecord[]>([]);

  const [trace, setTrace] = useState<AgentTraceSnapshot>({
    stage: "IDLE",
    redactionCount: 0,
    demoMode: true,
    demoReason: "Offline-Safe Deterministic Pipeline",
  });

  const [packet, setPacket] = useState<ClaimHaqPacketState | null>(null);
  const [auditResult, setAuditResult] = useState(() =>
    runDeterministicClaimAudit(CLAIM_FIXTURES[0].items, {
      vehicleAgeMonths: CLAIM_FIXTURES[0].vehicleAgeMonths,
      riders: CLAIM_FIXTURES[0].riders,
      claimFiledDateISO: CLAIM_FIXTURES[0].claimFiledDateISO,
      hasSatisfactionNoteClause: CLAIM_FIXTURES[0].hasSatisfactionNoteClause,
      isLumpSumOfferWithoutBreakdown:
        CLAIM_FIXTURES[0].isLumpSumOfferWithoutBreakdown,
      hasLateIntimationDenial: CLAIM_FIXTURES[0].hasLateIntimationDenial,
    })
  );

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  useEffect(() => {
    listClaimRecords()
      .then(setSavedCases)
      .catch(() => {});
  }, []);

  async function executeFullPipeline(
    caseId: string,
    text: string,
    ageMonths: number,
    filedISO: string,
    riderCfg: RiderOverrideConfig,
    seedItems: RawClaimLineItem[],
    docFlags: typeof flags
  ) {
    setTrace((prev) => ({ ...prev, stage: "STAGE_1_EXTRACT" }));
    const extractRes = await runExtractStage(text, seedItems, docFlags);
    setTokenMap(extractRes.tokenMap);

    setTrace({
      stage: "STAGE_2_AUDIT",
      redactionCount: extractRes.redactionCount,
      demoMode: extractRes.usedFallback,
      demoReason: extractRes.reason ?? "",
    });

    const mergedFlags = {
      hasSatisfactionNoteClause:
        docFlags.hasSatisfactionNoteClause ||
        /satisfaction\s+note/i.test(text),
      isLumpSumOfferWithoutBreakdown:
        docFlags.isLumpSumOfferWithoutBreakdown ||
        /lump[\s-]?sum/i.test(text),
      hasLateIntimationDenial:
        docFlags.hasLateIntimationDenial || /late\s+intimation/i.test(text),
    };
    setFlags(mergedFlags);
    setRawItems(extractRes.items);

    const ctx = {
      vehicleAgeMonths: ageMonths,
      riders: riderCfg,
      claimFiledDateISO: filedISO,
      ...mergedFlags,
    };
    const nextAudit = runDeterministicClaimAudit(extractRes.items, ctx);
    setAuditResult(nextAudit);

    setTrace((prev) => ({ ...prev, stage: "STAGE_3_CRITIQUE" }));
    const critiqueRes = await runCritiqueStage(caseId, nextAudit, ctx);
    setPacket(critiqueRes.packet);

    const hash = await hashTextSha256(text);
    setEvidenceSha256(hash);

    setTrace({
      stage: "READY_FOR_APPROVAL",
      redactionCount: extractRes.redactionCount,
      demoMode: extractRes.usedFallback || critiqueRes.usedFallback,
      demoReason: critiqueRes.reason ?? extractRes.reason ?? "",
    });
  }

  useEffect(() => {
    void executeFullPipeline(
      CLAIM_FIXTURES[0].id,
      CLAIM_FIXTURES[0].rawDocumentText,
      CLAIM_FIXTURES[0].vehicleAgeMonths,
      CLAIM_FIXTURES[0].claimFiledDateISO,
      CLAIM_FIXTURES[0].riders,
      CLAIM_FIXTURES[0].items,
      {
        hasSatisfactionNoteClause: CLAIM_FIXTURES[0].hasSatisfactionNoteClause,
        isLumpSumOfferWithoutBreakdown:
          CLAIM_FIXTURES[0].isLumpSumOfferWithoutBreakdown,
        hasLateIntimationDenial: CLAIM_FIXTURES[0].hasLateIntimationDenial,
      }
    );
  }, []);

  function recomputeAuditOnly(
    nextItems: RawClaimLineItem[],
    nextAge: number,
    nextFiledISO: string,
    nextRiders: RiderOverrideConfig,
    nextFlags: typeof flags
  ) {
    const nextAudit = runDeterministicClaimAudit(nextItems, {
      vehicleAgeMonths: nextAge,
      riders: nextRiders,
      claimFiledDateISO: nextFiledISO,
      ...nextFlags,
    });
    setAuditResult(nextAudit);
    setPacket((prev) =>
      prev
        ? {
            ...prev,
            waterfall: nextAudit.waterfall,
            trapsDetected: nextAudit.trapsDetected,
            formalEscalation: {
              ...prev.formalEscalation,
              forum: nextAudit.recommendedForum,
            },
            approvalStatus: "PENDING_REVIEW",
          }
        : null
    );
  }

  const handleLoadFixture = (fixture: ClaimFixture) => {
    startTransition(() => {
      setActiveFixture(fixture);
      setRawText(fixture.rawDocumentText);
      setVehicleAgeMonths(fixture.vehicleAgeMonths);
      setClaimFiledDateISO(fixture.claimFiledDateISO);
      setRiders(fixture.riders);
      setRawItems(fixture.items);
      const nextFlags = {
        hasSatisfactionNoteClause: fixture.hasSatisfactionNoteClause,
        isLumpSumOfferWithoutBreakdown: fixture.isLumpSumOfferWithoutBreakdown,
        hasLateIntimationDenial: fixture.hasLateIntimationDenial,
      };
      setFlags(nextFlags);
      void executeFullPipeline(
        fixture.id,
        fixture.rawDocumentText,
        fixture.vehicleAgeMonths,
        fixture.claimFiledDateISO,
        fixture.riders,
        fixture.items,
        nextFlags
      );
    });
  };

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    const nextUrl = URL.createObjectURL(file);
    setPreviewUrl(nextUrl);
    const digest = await hashFileSha256(file);
    setEvidenceSha256(digest);
    if (file.type.startsWith("image/")) {
      const thumb = await compressThumbnail(file, 120_000).catch(() => "");
      setThumbnailDataUrl(thumb);
    }
  };

  const handleItemAmountChange = (
    id: string,
    field: "workshopPKR" | "surveyorApprovedPKR",
    value: number
  ) => {
    const clean = Number.isFinite(value) ? Math.max(0, value) : 0;
    const updated = rawItems.map((item) =>
      item.id === id
        ? {
            ...item,
            [field]: clean,
            extractionConfidence: "HIGH" as const,
          }
        : item
    );
    setRawItems(updated);
    recomputeAuditOnly(
      updated,
      vehicleAgeMonths,
      claimFiledDateISO,
      riders,
      flags
    );
  };

  const handleSaveCase = async () => {
    if (!packet) return;
    const record: StoredClaimRecord = {
      caseId: `${packet.caseId}-${Date.now()}`,
      title: activeFixture.vehicleLabel,
      savedAtISO: new Date().toISOString(),
      evidenceSha256: evidenceSha256 || "local-text",
      thumbnailDataUrl: thumbnailDataUrl || undefined,
      disputedOvercutPKR: packet.waterfall.disputedOvercutPKR,
      policyEntitlementPKR: packet.waterfall.policyEntitlementPKR,
      surveyorOfferPKR: packet.waterfall.surveyorOfferPKR,
      approvalStatus: packet.approvalStatus,
      payloadJson: JSON.stringify({
        packet,
        rawItems,
        riders,
        vehicleAgeMonths,
      }),
    };
    await saveClaimRecord(record);
    setSavedCases(await listClaimRecords());
  };

  const handleCopyApproved = async (
    approved: ApprovedPacket<ClaimHaqPacketState>
  ) => {
    const text = restorePII(
      `${approved.stage0WhatsAppDraft.english}\n\n${approved.stage0WhatsAppDraft.romanUrdu}`,
      tokenMap
    );
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
    }
  };

  const handlePrintApproved = (
    _approved: ApprovedPacket<ClaimHaqPacketState>
  ) => {
    window.print();
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-slate-900">
      <header className="no-print bg-[#0F172A] text-white border-b border-slate-800">
        <div className="mx-auto max-w-5xl px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-600 text-xs font-extrabold">
                CH
              </span>
              <h1 className="text-lg font-extrabold tracking-tight">
                ClaimHaq
              </h1>
              <span className="rounded bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-emerald-300">
                {auditResult.terminologyMode}
              </span>
            </div>
            <p className="text-xs text-slate-300 mt-0.5">
              Stop leaving lakhs on the surveyor&apos;s table.
            </p>
          </div>

          <div className="flex items-center gap-3 tabular-nums">
            <div className="text-right">
              <div className="text-[11px] text-slate-400">
                Recoverable Overcut
              </div>
              <div
                data-testid="hero-overcut-pkr"
                className="text-base sm:text-lg font-extrabold text-emerald-400"
              >
                PKR{" "}
                {auditResult.waterfall.disputedOvercutPKR.toLocaleString(
                  "en-PK"
                )}
              </div>
            </div>
          </div>
        </div>
      </header>

      <main className="no-print mx-auto w-full max-w-5xl flex-1 px-3 sm:px-4 py-4 space-y-4">
        <JudgeWalkthrough onLoadFixture={handleLoadFixture} />

        <AgentTraceBar trace={trace} />

        <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700">
          <Camera className="h-4 w-4 text-slate-600 shrink-0" />
          <span>{DASHCAM_SAFETY_REMINDER}</span>
        </div>

        {/* Stage 1 & Policy Riders */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <FileText className="h-4 w-4 text-slate-700" />
                Stage 1: Estimate &amp; Surveyor Sheet Input
              </h2>
              <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer">
                <Upload className="h-3.5 w-3.5" />
                <span>Attach Photo / PDF</span>
                <input
                  type="file"
                  accept="image/*,.pdf"
                  onChange={handleFileUpload}
                  className="sr-only"
                />
              </label>
            </div>

            <textarea
              aria-label="Workshop estimate and surveyor deduction text"
              rows={4}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              className="w-full rounded-lg border border-slate-300 p-2.5 text-xs font-mono text-slate-800 focus:border-emerald-600 focus:outline-none"
            />

            <div className="flex flex-wrap items-center justify-between gap-2">
              {evidenceSha256 && (
                <span className="text-[11px] font-mono text-slate-500 truncate max-w-xs">
                  SHA-256: {evidenceSha256.slice(0, 16)}…
                </span>
              )}
              <button
                type="button"
                disabled={isPending}
                onClick={() =>
                  startTransition(() => {
                    void executeFullPipeline(
                      activeFixture.id,
                      rawText,
                      vehicleAgeMonths,
                      claimFiledDateISO,
                      riders,
                      rawItems,
                      flags
                    );
                  })
                }
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
              >
                {isPending ? "Running Agent…" : "Run 3-Stage Claim Audit"}
              </button>
            </div>
          </div>

          {/* Policy & Rider Overrides */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
            <h2 className="text-sm font-bold text-slate-900">
              Policy &amp; Rider Controls
            </h2>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <label className="space-y-1">
                <span className="text-slate-600 font-medium">Insurer Preset</span>
                <select
                  value={riders.insurerPreset}
                  onChange={(e) => {
                    const next = {
                      ...riders,
                      insurerPreset: e.target.value as InsurerPresetId,
                    };
                    setRiders(next);
                    recomputeAuditOnly(
                      rawItems,
                      vehicleAgeMonths,
                      claimFiledDateISO,
                      next,
                      flags
                    );
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                >
                  <option value="PAK_QATAR_TAKAFUL">Pak-Qatar Takaful</option>
                  <option value="IGI">IGI General</option>
                  <option value="EFU">EFU General</option>
                  <option value="CUSTOM_PMD">Custom PMD</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-slate-600 font-medium">
                  Vehicle Age (Months)
                </span>
                <input
                  type="number"
                  min={0}
                  max={180}
                  value={vehicleAgeMonths}
                  onChange={(e) => {
                    const age = Math.max(0, Number(e.target.value) || 0);
                    setVehicleAgeMonths(age);
                    recomputeAuditOnly(
                      rawItems,
                      age,
                      claimFiledDateISO,
                      riders,
                      flags
                    );
                  }}
                  className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs tabular-nums"
                />
              </label>
            </div>

            <div className="space-y-2 text-xs">
              <label className="flex items-center justify-between rounded-lg border border-slate-200 px-2.5 py-2 cursor-pointer">
                <span className="font-medium text-slate-800">
                  Zero-Depreciation Rider (0%)
                </span>
                <input
                  type="checkbox"
                  checked={riders.zeroDepreciationRider}
                  onChange={(e) => {
                    const next = {
                      ...riders,
                      zeroDepreciationRider: e.target.checked,
                    };
                    setRiders(next);
                    recomputeAuditOnly(
                      rawItems,
                      vehicleAgeMonths,
                      claimFiledDateISO,
                      next,
                      flags
                    );
                  }}
                  className="h-4 w-4 rounded text-emerald-600"
                />
              </label>

              <label className="flex items-center justify-between rounded-lg border border-slate-200 px-2.5 py-2 cursor-pointer">
                <span className="font-medium text-slate-800">
                  Tracker Waiver Applied
                </span>
                <input
                  type="checkbox"
                  checked={riders.trackerWaiverApplied}
                  onChange={(e) => {
                    const next = {
                      ...riders,
                      trackerWaiverApplied: e.target.checked,
                    };
                    setRiders(next);
                    recomputeAuditOnly(
                      rawItems,
                      vehicleAgeMonths,
                      claimFiledDateISO,
                      next,
                      flags
                    );
                  }}
                  className="h-4 w-4 rounded text-emerald-600"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs tabular-nums">
              <label className="space-y-1">
                <span className="text-slate-600">Sum Insured (PKR)</span>
                <input
                  type="number"
                  value={riders.sumInsuredPKR}
                  onChange={(e) => {
                    const next = {
                      ...riders,
                      sumInsuredPKR: Math.max(0, Number(e.target.value) || 0),
                    };
                    setRiders(next);
                    recomputeAuditOnly(
                      rawItems,
                      vehicleAgeMonths,
                      claimFiledDateISO,
                      next,
                      flags
                    );
                  }}
                  className="w-full rounded-lg border border-slate-300 px-2 py-1.5"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-600">Market Value (PKR)</span>
                <input
                  type="number"
                  value={riders.estimatedMarketValuePKR}
                  onChange={(e) => {
                    const next = {
                      ...riders,
                      estimatedMarketValuePKR: Math.max(
                        0,
                        Number(e.target.value) || 0
                      ),
                    };
                    setRiders(next);
                    recomputeAuditOnly(
                      rawItems,
                      vehicleAgeMonths,
                      claimFiledDateISO,
                      next,
                      flags
                    );
                  }}
                  className="w-full rounded-lg border border-slate-300 px-2 py-1.5"
                />
              </label>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs flex items-center justify-between">
              <span className="flex items-center gap-1.5 font-medium text-slate-700">
                <Clock className="h-3.5 w-3.5" />
                Sec 118 Timer:
              </span>
              <span
                className={`font-bold tabular-nums ${
                  auditResult.section118Breached
                    ? "text-red-700"
                    : "text-emerald-700"
                }`}
              >
                {auditResult.daysSinceFiled} / 90 days
              </span>
            </div>
          </div>
        </section>

        {/* Summary KPI Strip */}
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-nums">
          <div className="rounded-xl border border-slate-200 bg-white p-3">
            <div className="text-[11px] font-medium text-slate-500">
              Workshop Estimate
            </div>
            <div className="text-base font-bold text-slate-900 mt-0.5">
              PKR {auditResult.waterfall.workshopTotalPKR.toLocaleString("en-PK")}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-3">
            <div className="text-[11px] font-medium text-slate-500">
              Surveyor Offer
            </div>
            <div className="text-base font-bold text-amber-700 mt-0.5">
              PKR {auditResult.waterfall.surveyorOfferPKR.toLocaleString("en-PK")}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-3">
            <div className="text-[11px] font-medium text-slate-500">
              Policy Entitlement
            </div>
            <div className="text-base font-bold text-emerald-700 mt-0.5">
              PKR{" "}
              {auditResult.waterfall.policyEntitlementPKR.toLocaleString(
                "en-PK"
              )}
            </div>
          </div>
          <div className="rounded-xl border border-red-200 bg-red-50/50 p-3">
            <div className="text-[11px] font-medium text-red-700">
              Policy-Inconsistent Overcut
            </div>
            <div className="text-base font-extrabold text-red-700 mt-0.5">
              PKR{" "}
              {auditResult.waterfall.disputedOvercutPKR.toLocaleString("en-PK")}
            </div>
          </div>
        </section>

        {/* Waterfall Chart */}
        <WaterfallChart waterfall={auditResult.waterfall} />

        {/* Traps Detected */}
        {auditResult.trapsDetected.length > 0 && (
          <section className="rounded-xl border border-red-200 bg-red-50/60 p-4 space-y-2">
            <h3 className="text-sm font-bold text-red-900 flex items-center gap-1.5">
              <ShieldAlert className="h-4 w-4 text-red-600" />
              Policyholder Traps Detected ({auditResult.trapsDetected.length})
            </h3>
            <ul className="space-y-2">
              {auditResult.trapsDetected.map((trap) => (
                <li
                  key={trap.type}
                  className="rounded-lg border border-red-200 bg-white p-2.5 text-xs"
                >
                  <span className="inline-block rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white mr-2">
                    {trap.type}
                  </span>
                  <span className="text-slate-800">{trap.recommendedAction}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Line-by-line Deterministic Table */}
        <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs overflow-x-auto">
          <h3 className="text-sm font-bold text-slate-900 mb-3">
            Stage 2: Itemized Policy-Inconsistent Deductions
          </h3>
          <table className="w-full min-w-[600px] border-collapse text-xs tabular-nums">
            <thead>
              <tr className="border-b border-slate-200 text-left text-slate-600">
                <th className="py-2 pr-2">Part / Item</th>
                <th className="py-2 px-2 text-right">Workshop (PKR)</th>
                <th className="py-2 px-2 text-right">Surveyor (PKR)</th>
                <th className="py-2 px-2 text-right">Applied / Max</th>
                <th className="py-2 pl-2 text-right">Overcut (PKR)</th>
              </tr>
            </thead>
            <tbody>
              {auditResult.auditedItems.map((item) => (
                <tr key={item.id} className="border-b border-slate-100">
                  <td className="py-2.5 pr-2">
                    <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                      <span>{item.partName}</span>
                      {item.extractionConfidence === "LOW" && (
                        <span className="rounded-full bg-amber-100 border border-amber-300 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                          LOW CONFIDENCE — VERIFY
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {item.discrepancyReason}
                    </div>
                  </td>
                  <td className="py-2.5 px-2 text-right">
                    <input
                      type="number"
                      aria-label={`Workshop PKR for ${item.partName}`}
                      value={item.workshopPKR}
                      onChange={(e) =>
                        handleItemAmountChange(
                          item.id,
                          "workshopPKR",
                          Number(e.target.value)
                        )
                      }
                      className="w-24 rounded border border-slate-300 px-1.5 py-1 text-right"
                    />
                  </td>
                  <td className="py-2.5 px-2 text-right">
                    <input
                      type="number"
                      aria-label={`Surveyor PKR for ${item.partName}`}
                      value={item.surveyorApprovedPKR}
                      onChange={(e) =>
                        handleItemAmountChange(
                          item.id,
                          "surveyorApprovedPKR",
                          Number(e.target.value)
                        )
                      }
                      className="w-24 rounded border border-slate-300 px-1.5 py-1 text-right"
                    />
                  </td>
                  <td className="py-2.5 px-2 text-right text-slate-700">
                    {item.appliedDepPct}% / {item.maxPolicyDepPct}%
                  </td>
                  <td
                    className={`py-2.5 pl-2 text-right font-bold ${
                      item.overcutPKR > 0 ? "text-red-700" : "text-emerald-700"
                    }`}
                  >
                    {item.overcutPKR.toLocaleString("en-PK")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        {/* Stage 3: Surveyor Pushback Simulator & Drafts */}
        {packet && (
          <>
            <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <AlertTriangle className="h-4 w-4 text-amber-600" />
                  Stage 3: Predicted Surveyor Pushbacks
                </h3>
                <div className="space-y-2.5">
                  {packet.predictedPushbacks.map((p, idx) => (
                    <div
                      key={idx}
                      className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs space-y-1"
                    >
                      <div className="font-bold text-slate-900">
                        {p.likelySurveyorExcuse}
                      </div>
                      <div className="text-slate-700">
                        <strong>Counter-Evidence:</strong>{" "}
                        {p.counterEvidencePrompt}
                      </div>
                      <div className="text-[11px] font-medium text-emerald-800">
                        Anchor: {p.policyClauseAnchor}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
                <h3 className="text-sm font-bold text-slate-900">
                  Stage 0 WhatsApp Pushback (Editable — Resets Approval)
                </h3>
                <textarea
                  aria-label="English WhatsApp pushback draft"
                  rows={3}
                  value={packet.stage0WhatsAppDraft.english}
                  onChange={(e) =>
                    setPacket({
                      ...packet,
                      stage0WhatsAppDraft: {
                        ...packet.stage0WhatsAppDraft,
                        english: e.target.value,
                      },
                      approvalStatus: "PENDING_REVIEW",
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 p-2 text-xs"
                />
                <textarea
                  aria-label="Roman Urdu WhatsApp pushback draft"
                  rows={3}
                  value={packet.stage0WhatsAppDraft.romanUrdu}
                  onChange={(e) =>
                    setPacket({
                      ...packet,
                      stage0WhatsAppDraft: {
                        ...packet.stage0WhatsAppDraft,
                        romanUrdu: e.target.value,
                      },
                      approvalStatus: "PENDING_REVIEW",
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 p-2 text-xs"
                />
              </div>
            </section>

            {/* Human Approval Gate */}
            <ApprovalGate
              packet={packet}
              onApprove={() =>
                setPacket((prev) =>
                  prev ? { ...prev, approvalStatus: "USER_APPROVED" } : null
                )
              }
              onCopyApproved={handleCopyApproved}
              onPrintApproved={handlePrintApproved}
            />

            {/* Local IndexedDB Vault + Statutory Portals */}
            <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                    <HardDrive className="h-4 w-4 text-slate-700" />
                    Local Encrypted-Hash Vault ({savedCases.length})
                  </h3>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={handleSaveCase}
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                    >
                      <Save className="h-3.5 w-3.5" />
                      Save Case
                    </button>
                    {savedCases.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          const json = exportRecordsToJson(savedCases);
                          const blob = new Blob([json], {
                            type: "application/json",
                          });
                          const url = URL.createObjectURL(blob);
                          const a = document.createElement("a");
                          a.href = url;
                          a.download = "claimhaq-vault.json";
                          a.click();
                          URL.revokeObjectURL(url);
                        }}
                        className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        Export JSON
                      </button>
                    )}
                  </div>
                </div>
                {savedCases.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No saved cases yet. Click Save Case to store this audit offline in IndexedDB.
                  </p>
                ) : (
                  <ul className="space-y-1.5 text-xs">
                    {savedCases.map((rec) => (
                      <li
                        key={rec.caseId}
                        className="flex items-center justify-between rounded-lg border border-slate-200 px-2.5 py-1.5"
                      >
                        <div>
                          <div className="font-semibold text-slate-800">
                            {rec.title}
                          </div>
                          <div className="text-[11px] text-slate-500 tabular-nums">
                            Overcut: PKR{" "}
                            {rec.disputedOvercutPKR.toLocaleString("en-PK")}
                          </div>
                        </div>
                        <button
                          type="button"
                          aria-label={`Delete ${rec.title}`}
                          onClick={async () => {
                            await deleteClaimRecord(rec.caseId);
                            setSavedCases(await listClaimRecords());
                          }}
                          className="text-slate-400 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-2">
                <h3 className="text-sm font-bold text-slate-900">
                  Verified Escalation Forums ({auditResult.recommendedForum})
                </h3>
                <ul className="space-y-1.5 text-xs">
                  {auditResult.statutoryReferences.map((ref) => (
                    <li key={ref.url}>
                      <a
                        href={ref.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-emerald-800 hover:underline font-medium"
                      >
                        <span>{ref.label}</span>
                        <ExternalLink className="h-3 w-3 shrink-0" />
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          </>
        )}
      </main>

      {packet && (
        <PrintA4Packet
          packet={packet}
          auditedItems={auditResult.auditedItems}
          tokenMap={tokenMap}
        />
      )}

      <footer className="no-print border-t border-slate-200 bg-white py-3 px-4 text-center text-xs text-slate-600">
        Independent policyholder audit tool — not formal legal advice.
      </footer>
    </div>
  );
}
