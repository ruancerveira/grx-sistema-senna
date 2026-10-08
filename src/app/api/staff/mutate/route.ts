import { type NextRequest, NextResponse } from "next/server";
import { requireStaffSession } from "@/lib/auth/staff-cookie";
import { jsonFail, jsonOk, jsonFromUnknown } from "@/lib/api/http";
import * as repo from "@/lib/db/repo";
import { isShopExpense } from "@/lib/finance";

export const runtime = "nodejs";

export async function POST(request: NextRequest): Promise<NextResponse> {
  const session = await requireStaffSession();
  if (session === null) return jsonFail("Não autorizado.", 401);
  const actor = session.name;

  try {
    const action = await request.json();
    switch (action.op) {
      case "createClient": {
        const clientInput =
          session.role === "barbeiro" && session.barberId
            ? {
                ...action.input,
                preferredBarberId: action.input?.preferredBarberId ?? session.barberId,
              }
            : action.input;
        await repo.insertClient(actor, clientInput, action.id);
        break;
      }
      case "updateClient": {
        if (session.role === "barbeiro" && session.barberId) {
          const canAccess = await repo.canBarberAccessClient(action.id, session.barberId);
          if (!canAccess) {
            return jsonFail("Você não tem permissão para alterar clientes de outro profissional.", 403);
          }
        }
        const clientInput =
          session.role === "barbeiro" && session.barberId
            ? {
                ...action.input,
                preferredBarberId: action.input?.preferredBarberId ?? session.barberId,
              }
            : action.input;
        await repo.patchClient(actor, action.id, clientInput);
        break;
      }
      case "deleteClient": {
        if (session.role === "barbeiro" && session.barberId) {
          const canAccess = await repo.canBarberAccessClient(action.id, session.barberId);
          if (!canAccess) {
            return jsonFail("Você não tem permissão para remover clientes de outro profissional.", 403);
          }
        }
        await repo.removeClient(actor, action.id);
        break;
      }
      case "createPlan": {
        const planInput =
          session.role === "barbeiro" && session.barberId
            ? { ...action.input, barberId: session.barberId }
            : action.input;
        await repo.insertPlan(actor, planInput, action.id);
        break;
      }
      case "updatePlan": {
        if (session.role === "barbeiro" && session.barberId) {
          const canAccess = await repo.canBarberAccessPlan(action.id, session.barberId);
          if (!canAccess) {
            return jsonFail("Você não tem permissão para alterar este plano.", 403);
          }
        }
        const planInput =
          session.role === "barbeiro" && session.barberId
            ? { ...action.input, barberId: session.barberId }
            : action.input;
        await repo.patchPlan(actor, action.id, planInput);
        break;
      }
      case "deletePlan": {
        if (session.role === "barbeiro" && session.barberId) {
          const canAccess = await repo.canBarberAccessPlan(action.id, session.barberId);
          if (!canAccess) {
            return jsonFail("Você não tem permissão para remover este plano.", 403);
          }
        }
        await repo.removePlan(actor, action.id);
        break;
      }
      case "archiveClient": {
        if (session.role === "barbeiro" && session.barberId) {
          const canAccess = await repo.canBarberAccessClient(action.id, session.barberId);
          if (!canAccess) {
            return jsonFail("Você não tem permissão para arquivar clientes de outro profissional.", 403);
          }
        }
        await repo.archiveClient(actor, action.id);
        break;
      }
      case "createService": {
        const srvInput =
          session.role === "barbeiro" && session.barberId
            ? { ...action.input, barberId: session.barberId }
            : action.input;
        await repo.insertService(actor, srvInput);
        break;
      }
      case "updateService": {
        if (session.role === "barbeiro" && session.barberId) {
          const canAccess = await repo.canBarberAccessService(action.id, session.barberId);
          if (!canAccess) {
            return jsonFail("Você não tem permissão para alterar este serviço.", 403);
          }
        }
        const srvInput =
          session.role === "barbeiro" && session.barberId
            ? { ...action.input, barberId: session.barberId }
            : action.input;
        await repo.patchService(actor, action.id, srvInput);
        break;
      }
      case "deleteService": {
        if (session.role === "barbeiro" && session.barberId) {
          const canAccess = await repo.canBarberAccessService(action.id, session.barberId);
          if (!canAccess) {
            return jsonFail("Você não tem permissão para remover este serviço.", 403);
          }
        }
        await repo.removeService(actor, action.id);
        break;
      }
      case "createAppointment": {
        const apptInput =
          session.role === "barbeiro" && session.barberId
            ? { ...action.input, barberId: session.barberId }
            : action.input;
        await repo.insertAppointment(actor, apptInput);
        break;
      }
      case "updateAppointment": {
        if (session.role === "barbeiro" && session.barberId) {
          const canAccess = await repo.canBarberAccessAppointment(action.id, session.barberId);
          if (!canAccess) {
            return jsonFail("Você não tem permissão para alterar agendamentos de outro profissional.", 403);
          }
        }
        const apptInput =
          session.role === "barbeiro" && session.barberId
            ? { ...action.input, barberId: session.barberId }
            : action.input;
        await repo.patchAppointment(actor, action.id, apptInput);
        break;
      }
      case "setAppointmentStatus": {
        if (session.role === "barbeiro" && session.barberId) {
          const canAccess = await repo.canBarberAccessAppointment(action.id, session.barberId);
          if (!canAccess) {
            return jsonFail("Você não tem permissão para alterar agendamentos de outro profissional.", 403);
          }
        }
        await repo.setAppointmentStatus(actor, action.id, action.status, action.paymentMethod);
        break;
      }
      case "deleteAppointment": {
        if (session.role === "barbeiro" && session.barberId) {
          const canAccess = await repo.canBarberAccessAppointment(action.id, session.barberId);
          if (!canAccess) {
            return jsonFail("Você não tem permissão para remover agendamentos de outro profissional.", 403);
          }
        }
        await repo.removeAppointment(actor, action.id);
        break;
      }
      case "createProduct":
        await repo.insertProduct(actor, action.input);
        break;
      case "updateProduct":
        await repo.patchProduct(actor, action.id, action.input);
        break;
      case "deleteProduct":
        await repo.removeProduct(actor, action.id);
        break;
      case "sellProduct": {
        const sellerBarberId =
          session.role === "barbeiro" && session.barberId
            ? session.barberId
            : (action.barberId as string | undefined) || "senna";
        await repo.sellProduct(
          actor,
          action.productId,
          action.quantity,
          (action.paymentMethod as string | undefined) || "balcao",
          sellerBarberId,
        );
        break;
      }
      case "sellPlan": {
        if (session.role === "barbeiro" && session.barberId) {
          const canAccessPlan = await repo.canBarberAccessPlan(action.planId, session.barberId);
          if (!canAccessPlan) {
            return jsonFail("Você não tem permissão para vender planos de outro profissional.", 403);
          }
        }
        const sellRes = await repo.sellPlan(actor, action.clientId, action.planId, action.paymentMethod);
        if (!sellRes.ok) return jsonFail(sellRes.error, 400);
        break;
      }
      case "createExpense":
      case "updateExpense":
      case "deleteExpense": {
        if (session.role === "barbeiro") {
          if (!session.barberId) {
            return jsonFail("Sessão de barbeiro sem profissional associado.", 403);
          }
          if (action.op !== "deleteExpense" && isShopExpense({
            category: String(action.input?.category ?? ""),
            description: String(action.input?.description ?? ""),
          })) {
            return jsonFail("Despesas do Senna Shop são gerenciadas pelo administrador.", 403);
          }
          if (action.op !== "createExpense") {
            const canAccess = await repo.canBarberAccessExpense(action.id, session.barberId);
            if (!canAccess) {
              return jsonFail("Você não tem permissão para alterar despesas de outro profissional.", 403);
            }
          }
        }
        const expenseInput =
          session.role === "barbeiro" && session.barberId && action.op !== "deleteExpense"
            ? { ...action.input, barberId: session.barberId }
            : action.input;
        if (action.op === "createExpense") {
          await repo.insertExpense(actor, expenseInput);
        } else if (action.op === "updateExpense") {
          await repo.patchExpense(actor, action.id, expenseInput);
        } else {
          await repo.removeExpense(actor, action.id);
        }
        break;
      }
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
