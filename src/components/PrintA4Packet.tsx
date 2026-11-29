import type { AuditedLineItem, ClaimHaqPacketState } from "../lib/insuranceRules";
import { restorePII } from "../lib/piiRedactor";

interface PrintA4PacketProps {
  packet: ClaimHaqPacketState;
  auditedItems: AuditedLineItem[];
  tokenMap: Record<string, string>;
}

export function PrintA4Packet({
  packet,
  auditedItems,
  tokenMap,
}: PrintA4PacketProps) {
  if (packet.approvalStatus !== "USER_APPROVED") {
    return null;
  }

  const englishBody = restorePII(
    packet.formalEscalation.draftRebuttalEnglish,
    tokenMap
  );
  const urduBody = restorePII(
    packet.formalEscalation.draftRebuttalUrdu,
    tokenMap
  );

  return (
    <section
      aria-label="A4 Print Escalation Packet"
      className="print-only hidden bg-white p-4 text-black"
    >
      <header className="border-b-2 border-slate-900 pb-3 mb-4">
        <div className="flex justify-between items-baseline">
          <h1 className="text-xl font-bold">
            ClaimHaq — Policyholder Claim Reconciliation Packet
          </h1>
          <span className="text-xs font-mono">Case: {packet.caseId}</span>
        </div>
        <p className="text-xs text-slate-600 mt-1">
          Forum: {packet.formalEscalation.forum} | Claim Filed:{" "}
          {packet.claimFiledDateISO} | Status: USER_APPROVED
        </p>
      </header>

      <table className="w-full border-collapse text-xs mb-4 tabular-nums">
        <thead>
          <tr className="border-b border-slate-400 bg-slate-100 text-left">
            <th className="p-1.5">Part / Item</th>
            <th className="p-1.5 text-right">Workshop (PKR)</th>
            <th className="p-1.5 text-right">Max Dep %</th>
            <th className="p-1.5 text-right">Surveyor (PKR)</th>
            <th className="p-1.5 text-right">Overcut (PKR)</th>
          </tr>
        </thead>
        <tbody>
          {auditedItems.map((item) => (
            <tr key={item.id} className="border-b border-slate-200">
              <td className="p-1.5">{item.partName}</td>
              <td className="p-1.5 text-right">
                {item.workshopPKR.toLocaleString("en-PK")}
              </td>
              <td className="p-1.5 text-right">{item.maxPolicyDepPct}%</td>
              <td className="p-1.5 text-right">
                {item.surveyorApprovedPKR.toLocaleString("en-PK")}
              </td>
              <td className="p-1.5 text-right font-semibold">
                {item.overcutPKR.toLocaleString("en-PK")}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="grid grid-cols-2 gap-3 border border-slate-300 p-3 mb-4 text-xs tabular-nums">
        <div>
          <strong>Surveyor Offer:</strong> PKR{" "}
          {packet.waterfall.surveyorOfferPKR.toLocaleString("en-PK")}
        </div>
        <div>
          <strong>Policy Entitlement:</strong> PKR{" "}
          {packet.waterfall.policyEntitlementPKR.toLocaleString("en-PK")}
        </div>
        <div>
          <strong>Lawful Tax (Isolated):</strong> PKR{" "}
          {packet.waterfall.lawfulStatutoryTaxPKR.toLocaleString("en-PK")}
        </div>
        <div>
          <strong>Disputed Overcut:</strong> PKR{" "}
          {packet.waterfall.disputedOvercutPKR.toLocaleString("en-PK")}
        </div>
      </div>

      <div className="mb-4">
        <h2 className="text-sm font-bold mb-1">English Escalation Letter</h2>
        <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed border border-slate-200 p-2.5">
          {englishBody}
        </pre>
      </div>

      <div dir="rtl" lang="ur" className="urdu-rtl border border-slate-200 p-3">
        <h2 className="text-sm font-bold mb-1">اردو درخواست برائے نظرثانی کلیم</h2>
        <p className="text-sm whitespace-pre-wrap">{urduBody}</p>
      </div>

      <footer className="mt-4 pt-2 border-t border-slate-300 text-[10px] text-slate-600">
        Independent policyholder audit tool — not formal legal advice.
      </footer>
    </section>
  );
}
