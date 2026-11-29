export type InsurerPresetId = "IGI" | "PAK_QATAR_TAKAFUL" | "EFU" | "CUSTOM_PMD";

export interface RiderOverrideConfig {
  insurerPreset: InsurerPresetId;
  zeroDepreciationRider: boolean;
  customExcessPKR: number;
  trackerWaiverApplied: boolean;
  sumInsuredPKR: number;
  estimatedMarketValuePKR: number;
}

export type PartCategory =
  | "metal_body"
  | "plastic_glass"
  | "tyre_battery"
  | "aftermarket_accessory"
  | "labor"
  | "statutory_tax";

export interface RawClaimLineItem {
  id: string;
  partName: string;
  category: PartCategory;
  workshopPKR: number;
  surveyorApprovedPKR: number;
  extractionConfidence: "HIGH" | "MEDIUM" | "LOW";
}

export interface AuditedLineItem {
  id: string;
  partName: string;
  category: PartCategory;
  workshopPKR: number;
  surveyorApprovedPKR: number;
  appliedDepPct: number;
  maxPolicyDepPct: number;
  overcutPKR: number;
  discrepancyReason: string;
  extractionConfidence: "HIGH" | "MEDIUM" | "LOW";
}

export interface ClaimTrap {
  type:
    | "SATISFACTION_NOTE_WAIVER"
    | "LUMP_SUM_NO_BREAKDOWN"
    | "OVER_DEPRECIATION"
    | "LATE_INTIMATION_DENIAL";
  severity: "CRITICAL" | "WARNING";
  recommendedAction: string;
}

export interface PredictedPushback {
  likelySurveyorExcuse: string;
  counterEvidencePrompt: string;
  policyClauseAnchor: string;
}

export type EscalationForum =
  | "GRO"
  | "SDRC"
  | "SECP_XS"
  | "FIO_1082"
  | "SECTION_121_TRIBUNAL";

export interface ClaimHaqPacketState {
  caseId: string;
  claimFiledDateISO: string;
  waterfall: {
    workshopTotalPKR: number;
    lawfulDepreciationPKR: number;
    lawfulStatutoryTaxPKR: number;
    averageClauseAdjustmentPKR: number;
    disputedOvercutPKR: number;
    surveyorOfferPKR: number;
    policyEntitlementPKR: number;
  };
  trapsDetected: ClaimTrap[];
  predictedPushbacks: PredictedPushback[];
  stage0WhatsAppDraft: { english: string; romanUrdu: string };
  formalEscalation: {
    forum: EscalationForum;
    statutoryCitations: string[];
    draftRebuttalEnglish: string;
    draftRebuttalUrdu: string;
  };
  approvalStatus: "PENDING_REVIEW" | "USER_APPROVED";
}

export interface ClaimAuditContext {
  vehicleAgeMonths: number;
  riders: RiderOverrideConfig;
  claimFiledDateISO: string;
  asOfDateISO?: string;
  hasSatisfactionNoteClause?: boolean;
  isLumpSumOfferWithoutBreakdown?: boolean;
  hasLateIntimationDenial?: boolean;
}

export interface ClaimAuditResult {
  auditedItems: AuditedLineItem[];
  waterfall: ClaimHaqPacketState["waterfall"];
  trapsDetected: ClaimTrap[];
  daysSinceFiled: number;
  section118Breached: boolean;
  recommendedForum: EscalationForum;
  terminologyMode: "TAKAFUL" | "CONVENTIONAL";
  towingCapPKR: number;
  averageClauseRatio: number;
  statutoryReferences: Array<{ label: string; url: string }>;
}

export const VERIFIED_STATUTORY_LINKS: Array<{ label: string; url: string }> = [
  {
    label: "SECP-XS Insurance Complaint Portal",
    url: "https://xs.secp.gov.pk/",
  },
  {
    label: "Insurance Ordinance 2000 — Section 118 (90-Day Liquidated Damages)",
    url: "https://pakistankanoon.com/statutes.php/Insurance-Ordinance,-2000/Section-118/",
  },
  {
    label: "Federal Insurance Ombudsman (FIO Helpline 1082)",
    url: "https://www.bankingmohtasib.gov.pk/website/WebPages.aspx?pageid=10&lang=E",
  },
  {
    label: "NICL Complaints Resolution Forums (GRO / SDRC / FIO)",
    url: "https://nicl.com.pk/complaints-resolution-forums/",
  },
  {
    label: "Pak-Qatar Private Motor Takaful PMD (2026)",
    url: "https://www.pqgtl.com.pk/wp-content/uploads/2026/03/Private-Motor-PMD-1.pdf",
  },
  {
    label: "IGI Motor Policy Depreciation Schedule Reference",
    url: "https://www.scribd.com/document/862465133/2025-2F04-2FHOVPCDP01709",
  },
];

export const DASHCAM_SAFETY_REMINDER =
  "Tip: Lock or back up your dashcam SD card immediately so accident footage is not overwritten (no video upload needed here).";

export function getAgeDepreciationPct(vehicleAgeMonths: number): number {
  const months = Math.max(0, vehicleAgeMonths);
  if (months <= 6) return 5;
  if (months <= 12) return 10;
  if (months <= 24) return 20;
  if (months <= 36) return 30;
  if (months <= 48) return 40;
  if (months <= 60) return 50;
  return 60;
}

export function getMaxPolicyDepPct(
  category: PartCategory,
  vehicleAgeMonths: number,
  riders: RiderOverrideConfig
): number {
  if (category === "labor" || category === "statutory_tax") {
    return 0;
  }
  if (riders.zeroDepreciationRider && category !== "aftermarket_accessory") {
    return 0;
  }
  if (category === "tyre_battery" || category === "aftermarket_accessory") {
    return 50;
  }
  return getAgeDepreciationPct(vehicleAgeMonths);
}

export function computeDaysSinceFiled(
  claimFiledDateISO: string,
  asOfDateISO?: string
): number {
  const filed = new Date(claimFiledDateISO);
  const ref = asOfDateISO ? new Date(asOfDateISO) : new Date();
  if (Number.isNaN(filed.getTime()) || Number.isNaN(ref.getTime())) {
    return 0;
  }
  const diffMs = ref.getTime() - filed.getTime();
  return Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
}

export function selectEscalationForum(
  disputedOvercutPKR: number,
  daysSinceFiled: number
): EscalationForum {
  if (disputedOvercutPKR <= 0 && daysSinceFiled <= 90) {
    return "GRO";
  }
  if (disputedOvercutPKR > 2_500_000) {
    return "SECTION_121_TRIBUNAL";
  }
  if (daysSinceFiled > 90) {
    return "FIO_1082";
  }
  return "SDRC";
}

export function runDeterministicClaimAudit(
  items: RawClaimLineItem[],
  context: ClaimAuditContext
): ClaimAuditResult {
  const { vehicleAgeMonths, riders } = context;
  const isTakaful = riders.insurerPreset === "PAK_QATAR_TAKAFUL";
  const terminologyMode = isTakaful ? "TAKAFUL" : "CONVENTIONAL";
  const towingCapPKR = isTakaful ? 750 : 1500;

  const averageClauseRatio =
    riders.estimatedMarketValuePKR > 0 &&
    riders.sumInsuredPKR > 0 &&
    riders.sumInsuredPKR < riders.estimatedMarketValuePKR
      ? riders.sumInsuredPKR / riders.estimatedMarketValuePKR
      : 1;

  let workshopTotalPKR = 0;
  let lawfulDepreciationPKR = 0;
  let lawfulStatutoryTaxPKR = 0;
  let surveyorOfferBeforeExcessPKR = 0;
  let rawEntitlementBeforeAdjustmentsPKR = 0;
  let hasOverDepreciation = false;

  const auditedItems: AuditedLineItem[] = items.map((item) => {
    const workshopPKR = Math.max(0, Math.round(item.workshopPKR));
    const maxPolicyDepPct = getMaxPolicyDepPct(
      item.category,
      vehicleAgeMonths,
      riders
    );

    if (item.category === "statutory_tax") {
      lawfulStatutoryTaxPKR += workshopPKR;
      return {
        id: item.id,
        partName: item.partName,
        category: item.category,
        workshopPKR,
        surveyorApprovedPKR: Math.max(0, Math.round(item.surveyorApprovedPKR)),
        appliedDepPct: 0,
        maxPolicyDepPct: 0,
        overcutPKR: 0,
        discrepancyReason:
          "Statutory tax isolated separately from policy depreciation (0% overcut).",
        extractionConfidence: item.extractionConfidence,
      };
    }

    workshopTotalPKR += workshopPKR;
    const surveyorApprovedPKR = Math.max(
      0,
      Math.round(item.surveyorApprovedPKR)
    );
    surveyorOfferBeforeExcessPKR += surveyorApprovedPKR;

    const appliedDepPct =
      workshopPKR > 0
        ? Math.round(((workshopPKR - surveyorApprovedPKR) / workshopPKR) * 1000) /
          10
        : 0;

    const policyAllowedAfterDepPKR = Math.round(
      workshopPKR * (1 - maxPolicyDepPct / 100)
    );
    const lawfulDepForLinePKR = workshopPKR - policyAllowedAfterDepPKR;
    lawfulDepreciationPKR += lawfulDepForLinePKR;
    rawEntitlementBeforeAdjustmentsPKR += policyAllowedAfterDepPKR;

    const overcutPKR = Math.max(
      0,
      policyAllowedAfterDepPKR - surveyorApprovedPKR
    );

    if (overcutPKR > 0) {
      hasOverDepreciation = true;
    }

    let discrepancyReason = "Policy-consistent assessment.";
    if (overcutPKR > 0) {
      if (item.category === "labor") {
        discrepancyReason = `Policy-inconsistent labor deduction of ${appliedDepPct}% (labor carries 0% depreciation).`;
      } else if (riders.zeroDepreciationRider) {
        discrepancyReason = `Zero-Depreciation Rider active (0% max), but surveyor deducted ${appliedDepPct}%.`;
      } else {
        discrepancyReason = `Applied ${appliedDepPct}% vs. ${maxPolicyDepPct}% max ${isTakaful ? "PMD" : "policy"} slab for ${vehicleAgeMonths}-month vehicle.`;
      }
    }

    return {
      id: item.id,
      partName: item.partName,
      category: item.category,
      workshopPKR,
      surveyorApprovedPKR,
      appliedDepPct,
      maxPolicyDepPct,
      overcutPKR,
      discrepancyReason,
      extractionConfidence: item.extractionConfidence,
    };
  });

  const averageClauseEntitlementPKR = Math.round(
    rawEntitlementBeforeAdjustmentsPKR * averageClauseRatio
  );
  const averageClauseAdjustmentPKR =
    rawEntitlementBeforeAdjustmentsPKR - averageClauseEntitlementPKR;

  const effectiveExcessPKR = riders.trackerWaiverApplied
    ? 0
    : Math.max(0, Math.round(riders.customExcessPKR));

  const policyEntitlementPKR = Math.max(
    0,
    averageClauseEntitlementPKR - effectiveExcessPKR - lawfulStatutoryTaxPKR
  );
  const surveyorOfferPKR = Math.max(
    0,
    surveyorOfferBeforeExcessPKR - effectiveExcessPKR - lawfulStatutoryTaxPKR
  );
  const disputedOvercutPKR = Math.max(
    0,
    policyEntitlementPKR - surveyorOfferPKR
  );

  const trapsDetected: ClaimTrap[] = [];
  if (context.hasSatisfactionNoteClause) {
    trapsDetected.push({
      type: "SATISFACTION_NOTE_WAIVER",
      severity: "CRITICAL",
      recommendedAction:
        'Do NOT sign an unconditional Satisfaction Note as "full & final settlement" until policy-inconsistent deductions are reconciled or marked "Received Under Protest".',
    });
  }
  if (context.isLumpSumOfferWithoutBreakdown) {
    trapsDetected.push({
      type: "LUMP_SUM_NO_BREAKDOWN",
      severity: "CRITICAL",
      recommendedAction:
        "Demand an itemized part-by-part surveyor assessment sheet with depreciation percentages before accepting any lump-sum offer.",
    });
  }
  if (hasOverDepreciation && disputedOvercutPKR > 0) {
    trapsDetected.push({
      type: "OVER_DEPRECIATION",
      severity: "WARNING",
      recommendedAction: `Challenge PKR ${disputedOvercutPKR.toLocaleString("en-PK")} in policy-inconsistent deductions using the ${isTakaful ? "Participant Membership Document (PMD)" : "policy depreciation slab"}.`,
    });
  }
  if (context.hasLateIntimationDenial) {
    trapsDetected.push({
      type: "LATE_INTIMATION_DENIAL",
      severity: "WARNING",
      recommendedAction:
        "Attach FIR/roznamcha, workshop gate-entry slip, and call-center intimation log to rebut late-intimation delay.",
    });
  }

  const daysSinceFiled = computeDaysSinceFiled(
    context.claimFiledDateISO,
    context.asOfDateISO
  );
  const section118Breached = daysSinceFiled > 90;
  const recommendedForum = selectEscalationForum(
    disputedOvercutPKR,
    daysSinceFiled
  );

  return {
    auditedItems,
    waterfall: {
      workshopTotalPKR,
      lawfulDepreciationPKR,
      lawfulStatutoryTaxPKR,
      averageClauseAdjustmentPKR,
      disputedOvercutPKR,
      surveyorOfferPKR,
      policyEntitlementPKR,
    },
    trapsDetected,
    daysSinceFiled,
    section118Breached,
    recommendedForum,
    terminologyMode,
    towingCapPKR,
    averageClauseRatio,
    statutoryReferences: VERIFIED_STATUTORY_LINKS,
  };
}
