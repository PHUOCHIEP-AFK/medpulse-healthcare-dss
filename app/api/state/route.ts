import { desc, eq } from "drizzle-orm";
import { getDb } from "../../../db";
import { activities, arrivals, departments, equipment, purchaseOrders, shifts, supplies } from "../../../db/schema";
import { seedDemo } from "../../../lib/seed";

export const dynamic = "force-dynamic";
const jsonError = (error: unknown) => Response.json({ error: error instanceof Error ? error.message : "Lỗi không xác định" }, { status: 500 });
const validInt = (x: unknown, min = 0, max = 1000000) => Number.isInteger(x) && (x as number) >= min && (x as number) <= max;
const bad = (detail: string) => Response.json({ error: detail }, { status: 400 });
const stamp = () => new Date().toISOString();

export async function GET() {
  try {
    const db = getDb();
    const [d, a, s, sh, e, p, logs] = await Promise.all([
      db.select().from(departments),
      db.select().from(arrivals),
      db.select().from(supplies),
      db.select().from(shifts),
      db.select().from(equipment),
      db.select().from(purchaseOrders).orderBy(desc(purchaseOrders.createdAt)),
      db.select().from(activities).orderBy(desc(activities.createdAt)).limit(15),
    ]);
    return Response.json({ seeded: d.length > 0 && a.length > 0 && s.length > 0 && sh.length > 0 && e.length > 0, departments: d, arrivals: a, supplies: s, shifts: sh, equipment: e, orders: p, activities: logs });
  } catch (error) { return jsonError(error); }
}

export async function POST(request: Request) {
  try {
    const body = await request.json() as Record<string, unknown>;
    if (body.type === "seed") {
      const seeded = await seedDemo();
      return Response.json({ ok: true, seeded });
    }
    const db = getDb();
    let action = "";
    let detail = "";
    if (body.type === "beds") {
      if (!validInt(body.id, 1, 1000) || !validInt(body.occupied, 0, 10000)) return bad("Số giường không hợp lệ");
      const [dept] = await db.select().from(departments).where(eq(departments.id, body.id as number));
      if (!dept || (body.occupied as number) > dept.beds) return bad("Số giường sử dụng vượt sức chứa");
      await db.update(departments).set({ occupied: body.occupied as number }).where(eq(departments.id, dept.id));
      action = "Điều phối giường"; detail = `${dept.name}: ${dept.occupied} → ${body.occupied} giường`;
    } else if (body.type === "stock") {
      if (!validInt(body.id, 1, 1000) || !validInt(body.delta, -100000, 100000) || body.delta === 0) return bad("Số lượng nhập/xuất không hợp lệ");
      const [item] = await db.select().from(supplies).where(eq(supplies.id, body.id as number));
      if (!item || item.stock + (body.delta as number) < 0) return bad("Không đủ hàng trong kho");
      await db.update(supplies).set({ stock: item.stock + (body.delta as number), updatedAt: stamp() }).where(eq(supplies.id, item.id));
      action = (body.delta as number) > 0 ? "Nhập kho" : "Xuất kho"; detail = `${item.name}: ${body.delta} ${item.unit}`;
    } else if (body.type === "shift") {
      if (!validInt(body.id, 1, 100000) || !validInt(body.doctors, 0, 100) || !validInt(body.nurses, 0, 200)) return bad("Nhân sự ca trực không hợp lệ");
      const [row] = await db.select().from(shifts).where(eq(shifts.id, body.id as number));
      if (!row) return bad("Không tìm thấy ca trực");
      await db.update(shifts).set({ doctors: body.doctors as number, nurses: body.nurses as number }).where(eq(shifts.id, row.id));
      action = "Điều chỉnh ca trực"; detail = `${row.date} · ${row.shift} · khoa #${row.departmentId}: ${body.doctors} BS / ${body.nurses} ĐD`;
    } else if (body.type === "order") {
      if (!validInt(body.id, 1, 1000) || !validInt(body.quantity, 1, 100000)) return bad("Số lượng đặt mua không hợp lệ");
      const [item] = await db.select().from(supplies).where(eq(supplies.id, body.id as number));
      if (!item) return bad("Không tìm thấy vật tư");
      await db.insert(purchaseOrders).values({ supplyId: item.id, quantity: body.quantity as number, estimatedCost: (body.quantity as number) * item.unitPrice, status: "Chờ duyệt", createdAt: stamp() });
      action = "Tạo đề xuất mua"; detail = `${item.name}: ${body.quantity} ${item.unit}`;
    } else if (body.type === "approve") {
      if (!validInt(body.id, 1, 100000) || !["Đang xử lý", "Đã nhận", "Hủy"].includes(body.status as string)) return bad("Trạng thái đơn mua không hợp lệ");
      const [order] = await db.select().from(purchaseOrders).where(eq(purchaseOrders.id, body.id as number));
      if (!order) return bad("Không tìm thấy đơn mua");
      if (order.status === "Đã nhận" || order.status === "Hủy") return bad("Đơn mua đã kết thúc");
      if (body.status === "Đã nhận") {
        const [item] = await db.select().from(supplies).where(eq(supplies.id, order.supplyId));
        if (item) await db.update(supplies).set({ stock: item.stock + order.quantity, updatedAt: stamp() }).where(eq(supplies.id, item.id));
      }
      await db.update(purchaseOrders).set({ status: body.status as string }).where(eq(purchaseOrders.id, order.id));
      action = "Cập nhật đơn mua"; detail = `Đơn #${order.id}: ${body.status}`;
    } else if (body.type === "equipment") {
      if (!validInt(body.id, 1, 1000) || !validInt(body.utilization, 0, 100) || !["Đang hoạt động", "Bảo trì", "Ngưng hoạt động"].includes(body.status as string)) return bad("Thông tin thiết bị không hợp lệ");
      const [item] = await db.select().from(equipment).where(eq(equipment.id, body.id as number));
      if (!item) return bad("Không tìm thấy thiết bị");
      await db.update(equipment).set({ utilization: body.utilization as number, status: body.status as string }).where(eq(equipment.id, item.id));
      action = "Cập nhật thiết bị"; detail = `${item.name}: ${body.status}, hiệu suất ${body.utilization}%`;
    } else { return bad("Thao tác không được hỗ trợ"); }
    await db.insert(activities).values({ action, detail, createdAt: stamp() });
    return Response.json({ ok: true, action });
  } catch (error) { return jsonError(error); }
}
