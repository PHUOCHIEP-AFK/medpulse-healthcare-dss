import { integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const departments = sqliteTable("departments", {
  id: integer("id").primaryKey(),
  name: text("name").notNull(),
  shortName: text("short_name").notNull(),
  color: text("color").notNull(),
  beds: integer("beds").notNull(),
  occupied: integer("occupied").notNull(),
  doctors: integer("doctors").notNull(),
  nurses: integer("nurses").notNull(),
  avgStayDays: integer("avg_stay_days").notNull(),
  admissionRate: integer("admission_rate").notNull(),
});
export const arrivals = sqliteTable("arrivals", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  departmentId: integer("department_id").notNull().references(() => departments.id),
  date: text("date").notNull(),
  shift: text("shift").notNull(),
  count: integer("count").notNull(),
});
export const supplies = sqliteTable("supplies", {
  id: integer("id").primaryKey(),
  sku: text("sku").notNull(),
  name: text("name").notNull(),
  category: text("category").notNull(),
  unit: text("unit").notNull(),
  stock: integer("stock").notNull(),
  minStock: integer("min_stock").notNull(),
  dailyUse: real("daily_use").notNull(),
  leadDays: integer("lead_days").notNull(),
  unitPrice: integer("unit_price").notNull(),
  supplier: text("supplier").notNull(),
  updatedAt: text("updated_at").notNull(),
});
export const shifts = sqliteTable("shifts", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  departmentId: integer("department_id").notNull().references(() => departments.id),
  date: text("date").notNull(),
  shift: text("shift").notNull(),
  doctors: integer("doctors").notNull(),
  nurses: integer("nurses").notNull(),
});
export const equipment = sqliteTable("equipment", {
  id: integer("id").primaryKey(),
  code: text("code").notNull(),
  name: text("name").notNull(),
  departmentId: integer("department_id").notNull().references(() => departments.id),
  utilization: integer("utilization").notNull(),
  status: text("status").notNull(),
  maintenanceDue: text("maintenance_due").notNull(),
});
export const purchaseOrders = sqliteTable("purchase_orders", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  supplyId: integer("supply_id").notNull().references(() => supplies.id),
  quantity: integer("quantity").notNull(),
  estimatedCost: integer("estimated_cost").notNull(),
  status: text("status").notNull(),
  createdAt: text("created_at").notNull(),
});
export const activities = sqliteTable("activities", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  action: text("action").notNull(),
  detail: text("detail").notNull(),
  createdAt: text("created_at").notNull(),
});
