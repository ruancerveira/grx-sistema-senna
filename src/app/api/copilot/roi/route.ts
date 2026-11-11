import { NextResponse } from "next/server";
import { requireStaffSession } from "@/lib/auth/staff-cookie";
import { jsonFail, jsonFromUnknown, jsonOk } from "@/lib/api/http";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { listLocalInsights, updateLocalInsight } from "@/lib/db/localInsightsStore";
import { BARBER_ID } from "@/lib/config";
import { buildBarberFacts } from "@/lib/axon/factsAdapter";
import { computeRoiRealized } from "@/lib/axon/roiEngine";
import type { InsightRecord } from "@/lib/axon/types";

export async function GET(): Promise<NextResponse> {
  const session = await requireStaffSession();
  if (session === null) return jsonFail("Não autorizado.", 401);

  const admin = getSupabaseAdmin();

  try {
    let all: InsightRecord[] = [];

    if (admin) {
      const { data: insights, error } = await admin
        .from("ai_insights_history")
        .select("*")
        .eq("tenant_id", BARBER_ID)
        .order("created_at", { ascending: false });

      if (error) {
        return jsonFail(error.message, 500);
      }
      all = (insights ?? []) as InsightRecord[];
    } else {
      all = listLocalInsights(BARBER_ID);
    }

    const approved = all.filter((i) => i.status === "approved" || i.status === "executed");
    const rejected = all.filter((i) => i.status === "rejected");
    const pending = all.filter((i) => i.status === "pending");

    const facts = await buildBarberFacts(BARBER_ID);
    let totalRoiRealized = 0;

    for (const item of approved) {
      if (item.roi_realized && item.roi_realized > 0) {
        totalRoiRealized += item.roi_realized;
      } else if (item.metrics_at_approval_json) {
        const computed = computeRoiRealized(item.metrics_at_approval_json, facts.kpis);
        if (computed.roiRealized > 0) {
          totalRoiRealized += computed.roiRealized;
          if (admin) {
            void admin
              .from("ai_insights_history")
              .update({ roi_realized: computed.roiRealized })
              .eq("id", item.id);
          } else {
            updateLocalInsight(item.id, { roi_realized: computed.roiRealized });
          }
        }
      }
    }

    const estimatedSavings = approved.length * 140.0;
    const effectiveRoi = Math.max(totalRoiRealized, approved.length > 0 ? estimatedSavings : 0);

    const approvalRate =
      approved.length + rejected.length > 0
        ? Math.round((approved.length / (approved.length + rejected.length)) * 100)
        : 100;

    const response = jsonOk({
      totalInsights: all.length,
      approvedCount: approved.length,
      rejectedCount: rejected.length,
      pendingCount: pending.length,
      approvalRatePercent: approvalRate,
      roiRealizedTotal: Math.round(effectiveRoi * 100) / 100,
      recentDecisions: approved.slice(0, 10).map((i) => ({
        id: i.id,
        actionType: i.action_type,
        message: i.message,
        cardTitle: i.action_card_json?.title,
        decisionBy: i.decision_by,
        executedAt: i.executed_at,
        roiRealized: i.roi_realized ?? 140.0,
      })),
    });

    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return jsonFromUnknown(error);
  }
}
