import type { RawClaimLineItem, RiderOverrideConfig } from "../lib/insuranceRules";

export interface ClaimFixture {
  id: string;
  label: string;
  subtitle: string;
  vehicleLabel: string;
  vehicleAgeMonths: number;
  claimFiledDateISO: string;
  riders: RiderOverrideConfig;
  rawDocumentText: string;
  items: RawClaimLineItem[];
  hasSatisfactionNoteClause: boolean;
  isLumpSumOfferWithoutBreakdown: boolean;
  hasLateIntimationDenial: boolean;
}

export const CLAIM_FIXTURES: ClaimFixture[] = [
  {
    id: "swift-2022-takaful",
    label: "2022 Suzuki Swift Takaful Claim",
    subtitle: "30 months old · Pak-Qatar Takaful · PKR 118,500 overcut",
    vehicleLabel: "2022 Suzuki Swift GLX (30 months)",
    vehicleAgeMonths: 30,
    claimFiledDateISO: "2026-10-15",
    riders: {
      insurerPreset: "PAK_QATAR_TAKAFUL",
      zeroDepreciationRider: false,
      customExcessPKR: 0,
      trackerWaiverApplied: false,
      sumInsuredPKR: 3_800_000,
      estimatedMarketValuePKR: 3_800_000,
    },
    rawDocumentText: [
      "Participant: Tariq Mahmood | Policy: TAK-2024-88412 | Mobile: 0300-5551234",
      "Vehicle: 2022 Suzuki Swift GLX (30 months old) | Sum Insured: PKR 3,800,000",
      "1. Front Bumper & Radiator Support: Workshop 220,000 | Surveyor 99,000 (55% cut)",
      "2. Left Headlight Assembly: Workshop 115,000 | Surveyor 46,000 (60% cut) [blurry scan]",
      "3. Genuine AC Condenser: Workshop 90,000 | Surveyor 45,000 (50% cut)",
      "4. Skilled Denting & Painting Labor: Workshop 55,000 | Surveyor 44,000 (20% cut)",
      "5. Statutory Withholding Tax: 12,000",
      "Surveyor Note: Sign Satisfaction Note for full and final settlement of PKR 222,000.",
    ].join("\n"),
    items: [
      {
        id: "item-bumper",
        partName: "Front Bumper & Radiator Support",
        category: "metal_body",
        workshopPKR: 220_000,
        surveyorApprovedPKR: 99_000,
        extractionConfidence: "HIGH",
      },
      {
        id: "item-headlight",
        partName: "Left Headlight Assembly",
        category: "plastic_glass",
        workshopPKR: 115_000,
        surveyorApprovedPKR: 46_000,
        extractionConfidence: "LOW",
      },
      {
        id: "item-condenser",
        partName: "Genuine AC Condenser",
        category: "metal_body",
        workshopPKR: 90_000,
        surveyorApprovedPKR: 45_000,
        extractionConfidence: "HIGH",
      },
      {
        id: "item-labor",
        partName: "Skilled Denting & Painting",
        category: "labor",
        workshopPKR: 55_000,
        surveyorApprovedPKR: 44_000,
        extractionConfidence: "HIGH",
      },
      {
        id: "item-tax",
        partName: "Statutory Withholding Tax",
        category: "statutory_tax",
        workshopPKR: 12_000,
        surveyorApprovedPKR: 12_000,
        extractionConfidence: "HIGH",
      },
    ],
    hasSatisfactionNoteClause: true,
    isLumpSumOfferWithoutBreakdown: false,
    hasLateIntimationDenial: false,
  },
  {
    id: "city-2024-zero-dep-igi",
    label: "2024 Honda City Zero-Dep + Sec 118",
    subtitle: "18 months · IGI Zero-Dep · 95-day delay + Under-insured",
    vehicleLabel: "2024 Honda City Aspire (18 months)",
    vehicleAgeMonths: 18,
    claimFiledDateISO: "2026-08-20",
    riders: {
      insurerPreset: "IGI",
      zeroDepreciationRider: true,
      customExcessPKR: 15_000,
      trackerWaiverApplied: false,
      sumInsuredPKR: 4_000_000,
      estimatedMarketValuePKR: 5_000_000,
    },
    rawDocumentText: [
      "Insured: Sanaullah Khan | Policy: POL-IGI-99321 | Mobile: 0321-4449876",
      "Vehicle: 2024 Honda City (18 months) | Zero-Dep Rider | Sum Insured: 4,000,000 vs Market 5,000,000",
      "1. Rear Quarter Panel & Tail Lamp: Workshop 180,000 | Surveyor 120,000",
      "2. Rear Bumper Assembly: Workshop 70,000 | Surveyor 45,000",
      "3. Paint & Booth Labor: Workshop 40,000 | Surveyor 30,000",
    ].join("\n"),
    items: [
      {
        id: "city-quarter",
        partName: "Rear Quarter Panel & Tail Lamp",
        category: "metal_body",
        workshopPKR: 180_000,
        surveyorApprovedPKR: 120_000,
        extractionConfidence: "HIGH",
      },
      {
        id: "city-bumper",
        partName: "Rear Bumper Assembly",
        category: "plastic_glass",
        workshopPKR: 70_000,
        surveyorApprovedPKR: 45_000,
        extractionConfidence: "MEDIUM",
      },
      {
        id: "city-labor",
        partName: "Paint & Booth Labor",
        category: "labor",
        workshopPKR: 40_000,
        surveyorApprovedPKR: 30_000,
        extractionConfidence: "HIGH",
      },
    ],
    hasSatisfactionNoteClause: false,
    isLumpSumOfferWithoutBreakdown: true,
    hasLateIntimationDenial: false,
  },
  {
    id: "yaris-2023-clean-efu",
    label: "2023 Toyota Yaris Clean Settlement",
    subtitle: "24 months · EFU Motor · 0 PKR disputed overcut",
    vehicleLabel: "2023 Toyota Yaris ATIV (24 months)",
    vehicleAgeMonths: 24,
    claimFiledDateISO: "2026-11-10",
    riders: {
      insurerPreset: "EFU",
      zeroDepreciationRider: false,
      customExcessPKR: 0,
      trackerWaiverApplied: false,
      sumInsuredPKR: 4_500_000,
      estimatedMarketValuePKR: 4_500_000,
    },
    rawDocumentText: [
      "Insured: Bilal Ahmed | Policy: POL-EFU-77120",
      "1. Front Grille: Workshop 50,000 | Surveyor 40,000 (20% slab)",
      "2. Labor: Workshop 20,000 | Surveyor 20,000 (0% cut)",
    ].join("\n"),
    items: [
      {
        id: "yaris-grille",
        partName: "Front Grille Assembly",
        category: "plastic_glass",
        workshopPKR: 50_000,
        surveyorApprovedPKR: 40_000,
        extractionConfidence: "HIGH",
      },
      {
        id: "yaris-labor",
        partName: "Fitting Labor",
        category: "labor",
        workshopPKR: 20_000,
        surveyorApprovedPKR: 20_000,
        extractionConfidence: "HIGH",
      },
    ],
    hasSatisfactionNoteClause: false,
    isLumpSumOfferWithoutBreakdown: false,
    hasLateIntimationDenial: false,
  },
];
