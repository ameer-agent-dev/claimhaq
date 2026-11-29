import { useState } from "react";
import { Lock, Unlock, Copy, Printer, Check } from "lucide-react";

export type ApprovalState = "PENDING_REVIEW" | "USER_APPROVED";

export type ApprovedPacket<
  T extends { approvalStatus: ApprovalState }
> = T & { approvalStatus: "USER_APPROVED" };

export function assertUserApproved<
  T extends { approvalStatus: ApprovalState }
>(packet: T): ApprovedPacket<T> {
  if (packet.approvalStatus !== "USER_APPROVED") {
    throw new Error(
      "Human Approval Gate Violation: Packet must be USER_APPROVED before export, copy, share, or print."
    );
  }
  return packet as ApprovedPacket<T>;
}

interface ApprovalGateProps<T extends { approvalStatus: ApprovalState }> {
  packet: T;
  onApprove: () => void;
  onCopyApproved: (approved: ApprovedPacket<T>) => Promise<void>;
  onPrintApproved: (approved: ApprovedPacket<T>) => void;
}

export function ApprovalGate<T extends { approvalStatus: ApprovalState }>({
  packet,
  onApprove,
  onCopyApproved,
  onPrintApproved,
}: ApprovalGateProps<T>) {
  const [checked, setChecked] = useState(false);
  const [copied, setCopied] = useState(false);
  const isApproved = packet.approvalStatus === "USER_APPROVED";

  const handleCopy = async () => {
    const approved = assertUserApproved(packet);
    await onCopyApproved(approved);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handlePrint = () => {
    const approved = assertUserApproved(packet);
    onPrintApproved(approved);
  };

  return (
    <section
      aria-label="Human Approval Gate"
      data-testid="approval-gate"
      className={`no-print rounded-xl border-2 p-4 transition-colors ${
        isApproved
          ? "border-emerald-600 bg-emerald-50/40"
          : "border-amber-400 bg-amber-50/50"
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          {isApproved ? (
            <Unlock className="h-5 w-5 text-emerald-700 mt-0.5 shrink-0" />
          ) : (
            <Lock className="h-5 w-5 text-amber-700 mt-0.5 shrink-0" />
          )}
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              {isApproved
                ? "Human Approval Confirmed — Export & Print Unlocked"
                : "Mandatory Human Approval Gate"}
            </h3>
            <p className="text-xs text-slate-700 mt-0.5">
              Review all line-item figures and rebuttal drafts. Any edit automatically resets approval to{" "}
              <code className="font-mono text-[11px] bg-white px-1 py-0.5 rounded border border-slate-200">
                PENDING_REVIEW
              </code>
              .
            </p>
          </div>
        </div>
        <span
          data-testid="approval-status-badge"
          className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
            isApproved
              ? "bg-emerald-700 text-white"
              : "bg-amber-700 text-white"
          }`}
        >
          {packet.approvalStatus}
        </span>
      </div>

      {!isApproved && (
        <div className="mt-3 space-y-3 border-t border-amber-200 pt-3">
          <label className="flex items-start gap-2 text-xs text-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={checked}
              onChange={(e) => setChecked(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
            />
            <span>
              I have verified the workshop figures, depreciation slabs, and bilingual drafts for accuracy before sending.
            </span>
          </label>
          <button
            type="button"
            disabled={!checked}
            onClick={() => {
              onApprove();
              setChecked(false);
            }}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <Unlock className="h-3.5 w-3.5" />
            Approve &amp; Unlock Export / Print
          </button>
        </div>
      )}

      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={!isApproved}
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
        >
          {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? "Copied Approved Draft" : "Copy WhatsApp Pushback"}
        </button>

        <button
          type="button"
          disabled={!isApproved}
          onClick={handlePrint}
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
        >
          <Printer className="h-3.5 w-3.5" />
          Print Bilingual A4 Packet
        </button>
      </div>
    </section>
  );
}
