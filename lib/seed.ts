import { getDb } from "../db";
import { activities, arrivals, departments, equipment, purchaseOrders, shifts, supplies } from "../db/schema";

function day(offset = 0) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + offset);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}
const now = () => new Date().toISOString();

export async function seedDemo() {
  const db = getDb();
  const alreadySeeded = (await db.select({ id: arrivals.id }).from(arrivals).limit(1)).length > 0;
  if (!(await db.select({ id: departments.id }).from(departments).limit(1)).length) await db.insert(departments).values([
    { id: 1, name: "Cấp cứu", shortName: "CC", color: "#e66e4e", beds: 42, occupied: 39, doctors: 12, nurses: 24, avgStayDays: 3, admissionRate: 22 },
    { id: 2, name: "Nội tổng quát", shortName: "NỘI", color: "#3a83ca", beds: 86, occupied: 72, doctors: 18, nurses: 34, avgStayDays: 5, admissionRate: 31 },
    { id: 3, name: "Ngoại tổng quát", shortName: "NG", color: "#7c75d6", beds: 64, occupied: 51, doctors: 14, nurses: 27, avgStayDays: 5, admissionRate: 27 },
    { id: 4, name: "Nhi", shortName: "NHI", color: "#d39b35", beds: 58, occupied: 49, doctors: 12, nurses: 25, avgStayDays: 4, admissionRate: 24 },
    { id: 5, name: "Sản phụ khoa", shortName: "SPK", color: "#b66bab", beds: 52, occupied: 34, doctors: 11, nurses: 21, avgStayDays: 4, admissionRate: 27 },
    { id: 6, name: "Hồi sức tích cực", shortName: "ICU", color: "#239b92", beds: 28, occupied: 26, doctors: 9, nurses: 20, avgStayDays: 6, admissionRate: 35 },
  ]);

  const bases = [54, 46, 32, 40, 28, 14];
  const arrivalRows: (typeof arrivals.$inferInsert)[] = [];
  for (let n = -13; n <= 0; n++) {
    for (let dep = 1; dep <= 6; dep++) {
      const wave = Math.sin((n + dep * 2.3) * 0.8) * 0.11;
      const trend = (n + 13) * (dep === 1 || dep === 4 ? 0.006 : 0.002);
      const weekend = [0, 6].includes(new Date(day(n) + "T12:00:00Z").getUTCDay()) ? -0.1 : 0;
      ["Sáng", "Chiều", "Đêm"].forEach((shift, idx) => {
        const factor = [0.46, 0.35, 0.19][idx];
        const variation = Math.sin((dep * 19 + n * 5 + idx) * 0.7) * 1.7;
        arrivalRows.push({ departmentId: dep, date: day(n), shift, count: Math.max(1, Math.round(bases[dep - 1] * (1 + wave + trend + weekend) * factor + variation)) });
      });
    }
  }
  if (!(await db.select({ id: arrivals.id }).from(arrivals).limit(1)).length)
    for (let i = 0; i < arrivalRows.length; i += 18) await db.insert(arrivals).values(arrivalRows.slice(i, i + 18));

  if (!(await db.select({ id: supplies.id }).from(supplies).limit(1)).length) await db.insert(supplies).values([
    { id: 1, sku: "VT-001", name: "Khẩu trang N95", category: "Vật tư tiêu hao", unit: "cái", stock: 420, minStock: 500, dailyUse: 94, leadDays: 6, unitPrice: 12500, supplier: "MedSupply Việt Nam", updatedAt: now() },
    { id: 2, sku: "TH-002", name: "Dung dịch NaCl 0,9%", category: "Dịch truyền", unit: "chai", stock: 780, minStock: 650, dailyUse: 85, leadDays: 4, unitPrice: 18500, supplier: "Dược phẩm TW", updatedAt: now() },
    { id: 3, sku: "VT-003", name: "Bộ dây truyền dịch", category: "Vật tư tiêu hao", unit: "bộ", stock: 240, minStock: 320, dailyUse: 45, leadDays: 5, unitPrice: 9200, supplier: "MedSupply Việt Nam", updatedAt: now() },
    { id: 4, sku: "VT-004", name: "Găng tay y tế", category: "Vật tư tiêu hao", unit: "đôi", stock: 1850, minStock: 1200, dailyUse: 210, leadDays: 3, unitPrice: 2800, supplier: "An Phú Medical", updatedAt: now() },
    { id: 5, sku: "XN-005", name: "Bộ kit xét nghiệm nhanh", category: "Xét nghiệm", unit: "bộ", stock: 130, minStock: 220, dailyUse: 32, leadDays: 8, unitPrice: 48000, supplier: "Việt Lab", updatedAt: now() },
    { id: 6, sku: "VT-006", name: "Bơm kim tiêm 5ml", category: "Vật tư tiêu hao", unit: "cái", stock: 2800, minStock: 1600, dailyUse: 190, leadDays: 3, unitPrice: 1800, supplier: "An Phú Medical", updatedAt: now() },
    { id: 7, sku: "VT-007", name: "Mặt nạ thở oxy", category: "Thiết bị hỗ trợ", unit: "cái", stock: 175, minStock: 180, dailyUse: 21, leadDays: 7, unitPrice: 28000, supplier: "MedSupply Việt Nam", updatedAt: now() },
    { id: 8, sku: "TH-008", name: "Paracetamol 500mg", category: "Thuốc", unit: "viên", stock: 920, minStock: 500, dailyUse: 105, leadDays: 4, unitPrice: 1200, supplier: "Dược phẩm TW", updatedAt: now() },
  ]);

  const shiftRows: (typeof shifts.$inferInsert)[] = [];
  for (const offset of [0, 1]) {
    for (let dep = 1; dep <= 6; dep++) {
      ["Sáng", "Chiều", "Đêm"].forEach((shift, idx) => {
        shiftRows.push({
          departmentId: dep, date: day(offset), shift,
          doctors: Math.max(1, Math.round([12, 18, 14, 12, 11, 9][dep - 1] * [0.43, 0.34, 0.23][idx])),
          nurses: Math.max(2, Math.round([24, 34, 27, 25, 21, 20][dep - 1] * [0.4, 0.35, 0.25][idx])),
        });
      });
    }
  }
  if (!(await db.select({ id: shifts.id }).from(shifts).limit(1)).length)
    for (let i = 0; i < shiftRows.length; i += 15) await db.insert(shifts).values(shiftRows.slice(i,i+15));
  if (!(await db.select({ id: equipment.id }).from(equipment).limit(1)).length) await db.insert(equipment).values([
    { id: 1, code: "TB-001", name: "Máy thở Hamilton C3", departmentId: 6, utilization: 94, status: "Đang hoạt động", maintenanceDue: day(12) },
    { id: 2, code: "TB-002", name: "Máy siêu âm GE Voluson", departmentId: 5, utilization: 72, status: "Đang hoạt động", maintenanceDue: day(45) },
    { id: 3, code: "TB-003", name: "Máy CT 64 lát cắt", departmentId: 3, utilization: 87, status: "Đang hoạt động", maintenanceDue: day(5) },
    { id: 4, code: "TB-004", name: "Monitor theo dõi bệnh nhân", departmentId: 1, utilization: 98, status: "Đang hoạt động", maintenanceDue: day(18) },
    { id: 5, code: "TB-005", name: "Máy xét nghiệm huyết học", departmentId: 2, utilization: 66, status: "Bảo trì", maintenanceDue: day(-1) },
    { id: 6, code: "TB-006", name: "Máy truyền dịch tự động", departmentId: 4, utilization: 79, status: "Đang hoạt động", maintenanceDue: day(28) },
  ]);
  if (!(await db.select({ id: purchaseOrders.id }).from(purchaseOrders).limit(1)).length) await db.insert(purchaseOrders).values([
    { supplyId: 1, quantity: 600, estimatedCost: 7500000, status: "Chờ duyệt", createdAt: now() },
    { supplyId: 3, quantity: 400, estimatedCost: 3680000, status: "Đang xử lý", createdAt: now() },
  ]);
  if (!(await db.select({ id: activities.id }).from(activities).limit(1)).length) await db.insert(activities).values([
    { action: "Khởi tạo hệ thống", detail: "Nạp dữ liệu tổng hợp mô phỏng cho đồ án N4", createdAt: now() },
    { action: "Cảnh báo tồn kho", detail: "Khẩu trang N95 dưới ngưỡng tối thiểu", createdAt: now() },
    { action: "Giám sát giường", detail: "Hồi sức tích cực đạt mức sử dụng cao", createdAt: now() },
  ]);
  return !alreadySeeded;
}
