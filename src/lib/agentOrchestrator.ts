import { z } from "zod";
import { redactPII } from "./piiRedactor";
import { callWorkerWithShield } from "./geminiClient";
import {
  type ClaimAuditContext,
  type ClaimAuditResult,
  type ClaimHaqPacketState,
  type PredictedPushback,
  type RawClaimLineItem,
} from "./insuranceRules";

export type AgentStageStatus =
  | "IDLE"
  | "STAGE_1_EXTRACT"
  | "STAGE_2_AUDIT"
  | "STAGE_3_CRITIQUE"
  | "READY_FOR_APPROVAL";

export interface AgentTraceSnapshot {
  stage: AgentStageStatus;
  redactionCount: number;
  demoMode: boolean;
  demoReason: string;
}

const ExtractResponseSchema = z.object({
  items: z.array(
    z.object({
      id: z.string(),
      partName: z.string(),
      category: z.enum([
        "metal_body",
        "plastic_glass",
        "tyre_battery",
        "aftermarket_accessory",
        "labor",
        "statutory_tax",
      ]),
      workshopPKR: z.number().nonnegative(),
      surveyorApprovedPKR: z.number().nonnegative(),
      extractionConfidence: z.enum(["HIGH", "MEDIUM", "LOW"]),
    })
  ),
  hasSatisfactionNoteClause: z.boolean().optional(),
  isLumpSumOfferWithoutBreakdown: z.boolean().optional(),
  hasLateIntimationDenial: z.boolean().optional(),
});

const CritiqueResponseSchema = z.object({
  predictedPushbacks: z.array(
    z.object({
      likelySurveyorExcuse: z.string(),
      counterEvidencePrompt: z.string(),
      policyClauseAnchor: z.string(),
    })
  ),
  stage0WhatsAppDraft: z.object({
    english: z.string(),
    romanUrdu: z.string(),
  }),
  draftRebuttalEnglish: z.string(),
  draftRebuttalUrdu: z.string(),
});

export function buildDeterministicFallbackCritique(
  audit: ClaimAuditResult,
  context: ClaimAuditContext
): z.infer<typeof CritiqueResponseSchema> {
  const isTakaful = audit.terminologyMode === "TAKAFUL";
  const policyDoc = isTakaful ? "Participant Membership Document (PMD)" : "Motor Policy Schedule";
  const overcutFmt = audit.waterfall.disputedOvercutPKR.toLocaleString("en-PK");
  const entitlementFmt = audit.waterfall.policyEntitlementPKR.toLocaleString("en-PK");
  const offerFmt = audit.waterfall.surveyorOfferPKR.toLocaleString("en-PK");

  const predictedPushbacks: PredictedPushback[] = [
    {
      likelySurveyorExcuse:
        '"Plastic headlights and condenser carry 50%–60% wear-and-tear / pre-existing stone-chip deduction."',
      counterEvidencePrompt:
        "Attach pre-accident inspection photos from policy issuance and the 3S workshop job-card confirming impact-only damage.",
      policyClauseAnchor: `${policyDoc} — Age-Based Depreciation Table (${context.vehicleAgeMonths} months)`,
    },
    {
      likelySurveyorExcuse:
        '"Labor and denting/painting charges were capped under lump-sum market rate."',
      counterEvidencePrompt:
        "Cite authorized workshop labor tariff and point out that statutory motor policies apply 0% depreciation on skilled labor.",
      policyClauseAnchor: `${policyDoc} — Parts-Only Depreciation Clause (0% on Labor)`,
    },
  ];

  const stage0WhatsAppDraft = {
    english:
      audit.waterfall.disputedOvercutPKR > 0
        ? `Assalam-o-Alaikum, thank you for sharing the initial assessment (PKR ${offerFmt}). Under our ${policyDoc} for a ${context.vehicleAgeMonths}-month vehicle, maximum lawful depreciation yields PKR ${entitlementFmt}, leaving PKR ${overcutFmt} in policy-inconsistent deductions (including labor/over-depreciated parts). Kindly review the attached itemized reconciliation.`
        : `Assalam-o-Alaikum, thank you for sharing the assessment of PKR ${offerFmt}. Our ${policyDoc} reconciliation matches the policy slab cleanly. Please proceed with settlement.`,
    romanUrdu:
      audit.waterfall.disputedOvercutPKR > 0
        ? `Assalam-o-Alaikum, aap ki assessment (PKR ${offerFmt}) mili. ${policyDoc} ke mutabiq ${context.vehicleAgeMonths} mah ki gaari par qanooni entitlement PKR ${entitlementFmt} banti hai—PKR ${overcutFmt} ki policy-inconsistent deduction (labor aur extra depreciation) par barah-e-karam dobara ghaur farmayein.`
        : `Assalam-o-Alaikum, PKR ${offerFmt} ki assessment ${policyDoc} ke mutabiq durust hai. Barah-e-karam settlement process aage barhayein.`,
  };

  const sec118Line = audit.section118Breached
    ? ` Additionally, ${audit.daysSinceFiled} days have elapsed since claim filing, triggering liquidated damages under Section 118 of the Insurance Ordinance 2000.`
    : "";

  const draftRebuttalEnglish = [
    `Subject: Request for Policy-Aligned Claim Reconciliation (Disputed Overcut: PKR ${overcutFmt})`,
    "",
    `Dear ${isTakaful ? "Takaful Operator / Participant Takaful Fund (PTF) Grievance Desk" : "Claims Manager & Grievance Redressal Officer (GRO)"},`,
    "",
    `Workshop Estimate Total: PKR ${audit.waterfall.workshopTotalPKR.toLocaleString("en-PK")}`,
    `Lawful Policy Depreciation: PKR ${audit.waterfall.lawfulDepreciationPKR.toLocaleString("en-PK")}`,
    `Statutory Tax (Isolated, 0% Overcut): PKR ${audit.waterfall.lawfulStatutoryTaxPKR.toLocaleString("en-PK")}`,
    `Surveyor Offer: PKR ${offerFmt}`,
    `Policy Entitlement: PKR ${entitlementFmt} (Difference: PKR ${overcutFmt})`,
    "",
    `Kindly revise the assessment in line with the ${policyDoc} depreciation schedule and issue a breakdown before any Satisfaction Note is signed.${sec118Line}`,
  ].join("\n");

  const draftRebuttalUrdu =
    `موضوع: موٹر کلیم کی پالیسی کے مطابق نظرثانی کی درخواست (متنازعہ کٹوتی: ${overcutFmt} روپے)\n\n` +
    `محترم گریونس ریڈریسل آفیسر،\n` +
    `ورکشاپ تخمینہ کل رقم ${audit.waterfall.workshopTotalPKR.toLocaleString("en-PK")} روپے ہے، جبکہ پالیسی/پی ایم ڈی شیڈول کے مطابق جائز استحقاق ${entitlementFmt} روپے بنتا ہے۔ سروئیر کی پیشکش ${offerFmt} روپے میں ${overcutFmt} روپے کی پالیسی سے متصادم کٹوتی شامل ہے۔ براہِ کرم دفعہ 118 انشورنس آرڈیننس 2000 اور مقررہ ڈیپریسی ایشن ریٹس کے تحت نظرثانی فرمائیں۔`;

  return {
    predictedPushbacks,
    stage0WhatsAppDraft,
    draftRebuttalEnglish,
    draftRebuttalUrdu,
  };
}

export async function runExtractStage(
  rawDocumentText: string,
  fallbackItems: RawClaimLineItem[],
  flags: {
    hasSatisfactionNoteClause?: boolean;
    isLumpSumOfferWithoutBreakdown?: boolean;
    hasLateIntimationDenial?: boolean;
  }
): Promise<{
  items: RawClaimLineItem[];
  tokenMap: Record<string, string>;
  redactionCount: number;
  usedFallback: boolean;
  reason?: string;
}> {
  const { redactedText, tokenMap, redactionCount } = redactPII(rawDocumentText);

  const apiRes = await callWorkerWithShield(
    "/api/extract",
    { documentText: redactedText },
    ExtractResponseSchema,
    () => ({
      items: fallbackItems,
      hasSatisfactionNoteClause: flags.hasSatisfactionNoteClause,
      isLumpSumOfferWithoutBreakdown: flags.isLumpSumOfferWithoutBreakdown,
      hasLateIntimationDenial: flags.hasLateIntimationDenial,
    })
  );

  return {
    items: apiRes.data.items,
    tokenMap,
    redactionCount,
    usedFallback: apiRes.usedFallback,
    reason: apiRes.reason,
  };
}

export async function runCritiqueStage(
  caseId: string,
  audit: ClaimAuditResult,
  context: ClaimAuditContext
): Promise<{
  packet: ClaimHaqPacketState;
  usedFallback: boolean;
  reason?: string;
}> {
  const apiRes = await callWorkerWithShield(
    "/api/adversarial-critique",
    {
      caseId,
      vehicleAgeMonths: context.vehicleAgeMonths,
      terminologyMode: audit.terminologyMode,
      waterfall: audit.waterfall,
      auditedItems: audit.auditedItems,
      trapsDetected: audit.trapsDetected,
      daysSinceFiled: audit.daysSinceFiled,
    },
    CritiqueResponseSchema,
    () => buildDeterministicFallbackCritique(audit, context)
  );

  const packet: ClaimHaqPacketState = {
    caseId,
    claimFiledDateISO: context.claimFiledDateISO,
    waterfall: audit.waterfall,
    trapsDetected: audit.trapsDetected,
    predictedPushbacks: apiRes.data.predictedPushbacks.slice(0, 2),
    stage0WhatsAppDraft: apiRes.data.stage0WhatsAppDraft,
    formalEscalation: {
      forum: audit.recommendedForum,
      statutoryCitations: [
        "Insurance Ordinance 2000 — Section 118 (90-day settlement & liquidated damages)",
        "SECP-XS Insurance Complaint Portal (xs.secp.gov.pk)",
        "Federal Insurance Ombudsman (FIO Helpline 1082)",
        ...(audit.recommendedForum === "SECTION_121_TRIBUNAL"
          ? ["Insurance Ordinance 2000 — Section 121 Tribunal (> PKR 2.5M)"]
          : ["Small Disputes Resolution Committee (SDRC <= PKR 2.5M)"]),
      ],
      draftRebuttalEnglish: apiRes.data.draftRebuttalEnglish,
      draftRebuttalUrdu: apiRes.data.draftRebuttalUrdu,
    },
    approvalStatus: "PENDING_REVIEW",
  };

  return {
    packet,
    usedFallback: apiRes.usedFallback,
    reason: apiRes.reason,
  };
}
