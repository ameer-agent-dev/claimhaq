import { z } from "zod";

export const ExtractRequestSchema = z.object({
  documentText: z.string().min(1).max(20000),
});

export const ExtractedItemSchema = z.object({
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
});

export const ExtractOutputSchema = z.object({
  items: z.array(ExtractedItemSchema),
  hasSatisfactionNoteClause: z.boolean().optional(),
  isLumpSumOfferWithoutBreakdown: z.boolean().optional(),
  hasLateIntimationDenial: z.boolean().optional(),
});

export const CritiqueRequestSchema = z.object({
  caseId: z.string(),
  vehicleAgeMonths: z.number().nonnegative(),
  terminologyMode: z.enum(["TAKAFUL", "CONVENTIONAL"]),
  waterfall: z.object({
    workshopTotalPKR: z.number(),
    lawfulDepreciationPKR: z.number(),
    lawfulStatutoryTaxPKR: z.number(),
    averageClauseAdjustmentPKR: z.number(),
    disputedOvercutPKR: z.number(),
    surveyorOfferPKR: z.number(),
    policyEntitlementPKR: z.number(),
  }),
  auditedItems: z.array(z.any()),
  trapsDetected: z.array(z.any()),
  daysSinceFiled: z.number().nonnegative(),
});

export const CritiqueOutputSchema = z.object({
  predictedPushbacks: z
    .array(
      z.object({
        likelySurveyorExcuse: z.string(),
        counterEvidencePrompt: z.string(),
        policyClauseAnchor: z.string(),
      })
    )
    .min(1)
    .max(3),
  stage0WhatsAppDraft: z.object({
    english: z.string(),
    romanUrdu: z.string(),
  }),
  draftRebuttalEnglish: z.string(),
  draftRebuttalUrdu: z.string(),
});

export const EXTRACT_RESPONSE_JSON_SCHEMA = {
  type: "object",
  properties: {
    items: {
      type: "array",
      items: {
        type: "object",
        properties: {
          id: { type: "string" },
          partName: { type: "string" },
          category: {
            type: "string",
            enum: [
              "metal_body",
              "plastic_glass",
              "tyre_battery",
              "aftermarket_accessory",
              "labor",
              "statutory_tax",
            ],
          },
          workshopPKR: { type: "number" },
          surveyorApprovedPKR: { type: "number" },
          extractionConfidence: {
            type: "string",
            enum: ["HIGH", "MEDIUM", "LOW"],
          },
        },
        required: [
          "id",
          "partName",
          "category",
          "workshopPKR",
          "surveyorApprovedPKR",
          "extractionConfidence",
        ],
      },
    },
    hasSatisfactionNoteClause: { type: "boolean" },
    isLumpSumOfferWithoutBreakdown: { type: "boolean" },
    hasLateIntimationDenial: { type: "boolean" },
  },
  required: ["items"],
};

export const CRITIQUE_RESPONSE_JSON_SCHEMA = {
  type: "object",
  properties: {
    predictedPushbacks: {
      type: "array",
      items: {
        type: "object",
        properties: {
          likelySurveyorExcuse: { type: "string" },
          counterEvidencePrompt: { type: "string" },
          policyClauseAnchor: { type: "string" },
        },
        required: [
          "likelySurveyorExcuse",
          "counterEvidencePrompt",
          "policyClauseAnchor",
        ],
      },
    },
    stage0WhatsAppDraft: {
      type: "object",
      properties: {
        english: { type: "string" },
        romanUrdu: { type: "string" },
      },
      required: ["english", "romanUrdu"],
    },
    draftRebuttalEnglish: { type: "string" },
    draftRebuttalUrdu: { type: "string" },
  },
  required: [
    "predictedPushbacks",
    "stage0WhatsAppDraft",
    "draftRebuttalEnglish",
    "draftRebuttalUrdu",
  ],
};
