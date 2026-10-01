import { type NextRequest, NextResponse } from "next/server";
import { requireStaffSession } from "@/lib/auth/staff-cookie";
import { jsonFail, jsonOk, jsonFromUnknown } from "@/lib/api/http";
import * as repo from "@/lib/db/repo";

export const runtime = "nodejs";

export async function POST(request: NextRequest): Promise<NextResponse> {
  const session = await requireStaffSession();
  if (session === null) return jsonFail("Não autorizado.", 401);
  const actor = session.name;

  try {
    const action = await request.json();
    switch (action.op) {
      case "createClient":
        await repo.insertClient(actor, action.input, action.id);
        break;
      case "updateClient":
        await repo.patchClient(actor, action.id, action.input);
        break;
      case "deleteClient":
        await repo.removeClient(actor, action.id);
        break;
      case "createPlan": {
        const planInput =
          session.role === "barbeiro" && session.barberId
            ? { ...action.input, barberId: session.barberId }
            : action.input;
        await repo.insertPlan(actor, planInput, action.id);
        break;
      }
      case "updatePlan": {
        const planInput =
          session.role === "barbeiro" && session.barberId
            ? { ...action.input, barberId: session.barberId }
            : action.input;
        await repo.patchPlan(actor, action.id, planInput);
        break;
      }
      case "deletePlan":
        await repo.removePlan(actor, action.id);
        break;
      case "archiveClient":
        await repo.archiveClient(actor, action.id);
        break;
      case "createService": {
        const srvInput =
          session.role === "barbeiro" && session.barberId
            ? { ...action.input, barberId: session.barberId }
            : action.input;
        await repo.insertService(actor, srvInput);
        break;
      }
      case "updateService": {
        const srvInput =
          session.role === "barbeiro" && session.barberId
            ? { ...action.input, barberId: session.barberId }
            : action.input;
        await repo.patchService(actor, action.id, srvInput);
        break;
      }
      case "deleteService":
        await repo.removeService(actor, action.id);
        break;
      case "createAppointment": {
        const apptInput =
          session.role === "barbeiro" && session.barberId
            ? { ...action.input, barberId: session.barberId }
            : action.input;
        await repo.insertAppointment(actor, apptInput);
        break;
      }
      case "updateAppointment": {
        const apptInput =
          session.role === "barbeiro" && session.barberId
            ? { ...action.input, barberId: session.barberId }
            : action.input;
        await repo.patchAppointment(actor, action.id, apptInput);
        break;
      }
      case "setAppointmentStatus":
        await repo.setAppointmentStatus(actor, action.id, action.status, action.paymentMethod);
        break;
      case "deleteAppointment":
        await repo.removeAppointment(actor, action.id);
        break;
      case "createProduct":
        await repo.insertProduct(actor, action.input);
        break;
      case "updateProduct":
        await repo.patchProduct(actor, action.id, action.input);
        break;
      case "deleteProduct":
        await repo.removeProduct(actor, action.id);
        break;
      case "sellProduct":
        await repo.sellProduct(actor, action.productId, action.quantity, "balcao");
        break;
      case "sellPlan": {
        const sellRes = await repo.sellPlan(actor, action.clientId, action.planId, action.paymentMethod);
        if (!sellRes.ok) return jsonFail(sellRes.error, 400);
        break;
      }
      case "createExpense":
      case "updateExpense":
      case "deleteExpense":
        if (session.role === "barbeiro") {
          return jsonFail("Barbeiros não possuem permissão para gerenciar despesas.", 403);
        }
        if (action.op === "createExpense") {
          await repo.insertExpense(actor, action.input);
        } else if (action.op === "updateExpense") {
          await repo.patchExpense(actor, action.id, action.input);
        } else {
          await repo.removeExpense(actor, action.id);
        }
        break;
      case "resetOperational":
        if (session.role !== "admin") return jsonFail("Somente administradores.", 403);
        await repo.resetOperational(actor);
        break;
      case "clearAuditOnly":
        if (session.role !== "admin") return jsonFail("Somente administradores.", 403);
        await repo.clearAuditOnly(actor);
        break;
      case "createAgendaClosure":
        await repo.insertAgendaClosure(actor, action.input);
        break;
      case "deleteAgendaClosure":
        await repo.removeAgendaClosure(actor, action.id);
        break;
      default:
        return jsonFail("Operação desconhecida", 400);
    }
    return jsonOk({});
  } catch (error) {
    return jsonFromUnknown(error);
  }
}
