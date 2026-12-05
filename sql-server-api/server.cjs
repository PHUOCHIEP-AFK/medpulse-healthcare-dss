/*
 * MedPulse N4 — local SQL Server API (SQL Server Authentication).
 * Development/demo only. Listens on 127.0.0.1:3001; do not expose on a network.
 * Configure sql-server-api/.env and run from project root:
 * node --env-file=sql-server-api/.env sql-server-api/server.cjs
 */
const express = require("express");
const sql = require("mssql");
const access = require("../lib/access.json");
const { installAuth } = require("./auth.cjs");

const PORT = Number(process.env.API_PORT || 3001);
const HOST = "127.0.0.1";
const config = require("./config.cjs");

const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "50kb" }));

const validInt = (value, min = 0, max = 1000000) =>
  Number.isInteger(value) && value >= min && value <= max;

function fail(message, status = 400) {
  const error = new Error(message);
  error.status = status;
  throw error;
}

function sendError(response, error) {
  if (!error.status) console.error("[MedPulse SQL Server]", error);
  response.status(error.status || 500).json({
    error: error.status ? error.message : "Không thể truy vấn SQL Server. Xem Terminal đang chạy API để biết chi tiết.",
  });
}

function rows(queryResult) {
  return queryResult.recordset;
}

const auth = installAuth(app, sql, config, fail, sendError);
app.get("/api/health", (_request, response) => response.json({ apiVersion: 3 }));

// Column aliases match the MedPulse frontend's TypeScript State interface.
const readQueries = {
  departments: `SELECT id, name, short_name AS shortName, color, beds, occupied,
    doctors, nurses, avg_stay_days AS avgStayDays, admission_rate AS admissionRate, bed_slots AS bedSlots
    FROM dbo.departments ORDER BY id`,
  arrivals: `SELECT id, department_id AS departmentId, is_demo AS isDemo, is_actual AS isActual,
    CONVERT(varchar(10), [date], 23) AS [date], [shift], [count]
    FROM dbo.arrivals ORDER BY [date], department_id, id`,
  supplies: `SELECT id, sku, name, category, unit, stock, min_stock AS minStock,
    daily_use AS dailyUse, lead_days AS leadDays, unit_price AS unitPrice,
    supplier, CONVERT(varchar(30), updated_at, 126) AS updatedAt
    FROM dbo.supplies ORDER BY id`,
  shifts: `SELECT id, department_id AS departmentId,
    CONVERT(varchar(10), [date], 23) AS [date], [shift], doctors, nurses
    FROM dbo.shifts ORDER BY [date], department_id, id`,
  equipment: `SELECT id, code, name, department_id AS departmentId, utilization,
    status, CONVERT(varchar(10), maintenance_due, 23) AS maintenanceDue, maintenance_technician AS technician,
    maintenance_backup_id AS backupId, CONVERT(varchar(10),last_maintenance,23) AS lastMaintenance
    FROM dbo.equipment ORDER BY id`,
  orders: `SELECT id, supply_id AS supplyId, quantity,
    estimated_cost AS estimatedCost, status,
    CONVERT(varchar(30), created_at, 126) AS createdAt
    FROM dbo.purchase_orders ORDER BY created_at DESC, id DESC`,
  activities: `SELECT TOP (15) id, action, detail, actor,
    CONVERT(varchar(30), created_at, 126) AS createdAt
    FROM dbo.activities WHERE @isExecutive=1 OR actor=@actor ORDER BY created_at DESC, id DESC`,
  bedHistory: `SELECT department_id AS departmentId, CONVERT(varchar(10), snapshot_date,23) AS [date], beds, occupied
    FROM dbo.medpulse_bed_history WHERE snapshot_date>=DATEADD(day,-59,CONVERT(date,DATEADD(hour,7,SYSUTCDATETIME())))`,
  stockHistory: `SELECT id, supply_id AS supplyId, CONVERT(varchar(10),movement_date,23) AS [date], delta, balance
    FROM dbo.medpulse_stock_history WHERE movement_date>=DATEADD(day,-59,CONVERT(date,DATEADD(hour,7,SYSUTCDATETIME()))) ORDER BY id`,
  settings: `SELECT bed_warning AS bedWarning, bed_critical AS bedCritical,
    history_days AS historyDays, safety_days AS safetyDays, refresh_minutes AS refreshMinutes FROM dbo.medpulse_settings WHERE id=1`,
  staffProfiles: `SELECT id, name, profession, department_id AS departmentId, active
    FROM dbo.medpulse_staff ORDER BY name, id`,
  staffAssignments: `SELECT shift_id AS shiftId, staff_id AS staffId FROM dbo.medpulse_staff_assignments`,
};

app.get("/api/state", auth.requireUser, async (request, response) => {
  try {
    const pool = await sql.connect(config);
    const pairs = await Promise.all(Object.entries(readQueries)
      .filter(([key]) => !["staffProfiles","staffAssignments"].includes(key) || request.user.role === "nursing")
      .filter(([key]) => !["bedHistory","stockHistory"].includes(key) || access[request.user.role].pages.includes("reports"))
      .map(async ([key, query]) => {
      const read = pool.request();
      if (key === "activities") read.input("actor", sql.VarChar(50), request.user.username)
        .input("isExecutive", sql.Bit, request.user.role === "executive");
      return [key, rows(await read.query(query))];
    }));
    const state = Object.fromEntries(pairs);
    for (const department of state.departments) department.bedSlots = JSON.parse(department.bedSlots ?? "null");

    // SQL Server DECIMAL/BIGINT might come back as strings; charts need numbers.
    state.supplies = state.supplies.map((supply) => ({
      ...supply,
      dailyUse: Number(supply.dailyUse),
      unitPrice: Number(supply.unitPrice),
    }));
    state.orders = state.orders.map((order) => ({
      ...order,
      estimatedCost: Number(order.estimatedCost),
    }));
    const { pages } = access[request.user.role];
    const aggregate = pages.includes("reports");
    if (!aggregate && !pages.includes("inventory")) {
      state.supplies = [];
      state.orders = [];
    }
    if (!aggregate && !pages.includes("equipment")) state.equipment = [];
    if (!aggregate && !pages.includes("staff")) state.shifts = [];
    if (!aggregate && !pages.includes("staff") && !pages.includes("equipment")) state.arrivals = [];
    response.set("Cache-Control", "no-store").json({ ...state, settings: state.settings[0], seeded: true, apiVersion: 3 });
  } catch (error) {
    sendError(response, error);
  }
});

// Transactions keep a business update and the activity log together.
async function updateState(body, actor) {
  const pool = await sql.connect(config);
  const transaction = new sql.Transaction(pool);
  await transaction.begin(sql.ISOLATION_LEVEL.READ_COMMITTED);
  try {
    let action = "";
    let detail = "";
    const select = (id, text) => new sql.Request(transaction)
      .input("id", sql.Int, id).query(text);

    const readBeds = async id => rows(await select(id,
      "SELECT name, beds, occupied, bed_slots FROM dbo.departments WITH (UPDLOCK) WHERE id=@id"))[0];
    const loadSlots = department => department.bed_slots ? JSON.parse(department.bed_slots) :
      Array.from({length: department.beds}, (_, index) => index < department.occupied ? "occupied" : "free");
    const saveSlots = (id, slots, occupied) => new sql.Request(transaction)
      .input("id", sql.Int, id).input("slots", sql.NVarChar(sql.MAX), slots ? JSON.stringify(slots) : null)
      .input("occupied", sql.Int, occupied)
      .query("UPDATE dbo.departments SET bed_slots=@slots, occupied=@occupied WHERE id=@id");

    const snapshotBeds = id => select(id,`DECLARE @today date=CONVERT(date,DATEADD(hour,7,SYSUTCDATETIME()));
      UPDATE h SET beds=d.beds, occupied=d.occupied
      FROM dbo.medpulse_bed_history h JOIN dbo.departments d ON d.id=h.department_id
      WHERE h.snapshot_date=@today AND d.id=@id;
      IF @@ROWCOUNT=0 INSERT INTO dbo.medpulse_bed_history
        SELECT id,@today,beds,occupied FROM dbo.departments WHERE id=@id;`);
    const recordStock = (id, delta) => new sql.Request(transaction)
      .input("id",sql.Int,id).input("delta",sql.Int,delta)
      .query(`INSERT INTO dbo.medpulse_stock_history (supply_id,movement_date,delta,balance)
        SELECT id,CONVERT(date,DATEADD(hour,7,SYSUTCDATETIME())),@delta,stock FROM dbo.supplies WHERE id=@id;`);

    if (body.type === "bed-slot") {
      const labels = { occupied: "Đang sử dụng", free: "Trống", cleaning: "Đang vệ sinh", locked: "Khóa sửa chữa" };
      if (!validInt(body.id, 1, 1000) || !validInt(body.slot, 1, 10000) ||
          !Object.hasOwn(labels, body.status) || !Object.hasOwn(labels, body.previous))
        fail("Trạng thái giường không hợp lệ.");
      const department = await readBeds(body.id);
      if (!department || body.slot > department.beds) fail("Không tìm thấy giường.");
      const slots = loadSlots(department);
      if (slots[body.slot - 1] !== body.previous) fail("Giường vừa được cập nhật. Hãy tải lại dữ liệu.", 409);
      if (body.previous === "locked" && body.status !== "free") fail("Mở khóa giường trước khi đổi trạng thái.");
      if (body.status === "locked" && body.previous === "occupied") fail("Chỉ khóa giường sau khi giường hết sử dụng.");
      slots[body.slot - 1] = body.status;
      await saveSlots(body.id, slots, slots.filter(status => status === "occupied").length);
      action = "Cập nhật tình trạng giường";
      detail = `${department.name}, giường ${body.slot}: ${labels[body.status]}`;
    } else if (body.type === "settings") {
      if (!validInt(body.bedWarning, 1, 99) || !validInt(body.bedCritical, body.bedWarning + 1, 100) ||
          !validInt(body.historyDays, 3, 60) || !validInt(body.safetyDays ?? 4, 0, 365) || !validInt(body.refreshMinutes ?? 5, 1, 120)) fail("Ngưỡng hoặc số ngày lịch sử không hợp lệ.");
      await new sql.Request(transaction).input("warning", sql.Int, body.bedWarning)
        .input("critical", sql.Int, body.bedCritical).input("days", sql.Int, body.historyDays)
        .input("safety", sql.Int, body.safetyDays ?? 4).input("refresh", sql.Int, body.refreshMinutes ?? 5)
        .query("UPDATE dbo.medpulse_settings SET bed_warning=@warning,bed_critical=@critical,history_days=@days,safety_days=@safety,refresh_minutes=@refresh WHERE id=1");
      action = "Cấu hình cảnh báo và dự báo";
      detail = `Giường: theo dõi từ ${body.bedWarning}%, mức cao từ ${body.bedCritical}%; lịch sử dự báo ${body.historyDays} ngày; dự trữ ${body.safetyDays ?? 4} ngày; làm mới ${body.refreshMinutes ?? 5} phút`;
    } else if (body.type === "department") {
      if (!validInt(body.id, 0, 1000) || typeof body.name !== "string" || !body.name.trim() || body.name.length > 100 ||
          typeof body.shortName !== "string" || !body.shortName.trim() || body.shortName.length > 30 ||
          !validInt(body.beds, 0, 10000)) fail("Thông tin khoa hoặc sức chứa không hợp lệ.");
      if (body.id===0) {
        const inserted=await new sql.Request(transaction).input("name",sql.NVarChar(100),body.name.trim())
          .input("short",sql.NVarChar(30),body.shortName.trim()).input("beds",sql.Int,body.beds)
          .query(`DECLARE @newId int=(SELECT COALESCE(MAX(id),0)+1 FROM dbo.departments WITH(UPDLOCK,HOLDLOCK));
            IF @newId<=1000 INSERT INTO dbo.departments
              (id,name,short_name,color,beds,occupied,doctors,nurses,avg_stay_days,admission_rate)
              OUTPUT INSERTED.id VALUES(@newId,@name,@short,'#0284c7',@beds,0,0,0,4,10);`);
        if (!inserted.recordset?.length) fail("Đã hết mã danh mục khoa.");
        body.id=inserted.recordset[0].id;
        action="Thêm chuyên khoa";
        detail=`${body.name}: ${body.beds} giường`;
      } else {
      const department = await readBeds(body.id);
      if (!department || department.occupied > body.beds) fail("Sức chứa không hợp lệ.");
      const slots = department.bed_slots ? loadSlots(department) : null;
      if (slots && slots.slice(body.beds).some(status => status !== "free"))
        fail("Chỉ có thể loại khỏi danh mục các giường cuối đang trống.");
      if (slots) {
        const resized = Array.from({length: body.beds}, (_, index) => slots[index] ?? "free");
        await saveSlots(body.id, resized, department.occupied);
      }
      const result = await new sql.Request(transaction).input("id", sql.Int, body.id)
        .input("name", sql.NVarChar(100), body.name.trim()).input("short", sql.NVarChar(30), body.shortName.trim())
        .input("beds", sql.Int, body.beds)
        .query("UPDATE dbo.departments SET name=@name,short_name=@short,beds=@beds WHERE id=@id AND occupied<=@beds");
      if (!result.rowsAffected[0]) fail("Không tìm thấy khoa hoặc sức chứa nhỏ hơn số giường đang dùng.");
      action = "Cập nhật danh mục khoa";
      detail = `${body.name}: ${body.beds} giường`;
      }
    } else if (body.type === "staff-profile") {
      if (!validInt(body.id, 0) || !validInt(body.departmentId, 1, 1000) ||
          typeof body.name !== "string" || !body.name.trim() || body.name.length > 100 ||
          !["Bác sĩ", "Điều dưỡng"].includes(body.profession) || typeof body.active !== "boolean") fail("Hồ sơ nhân sự không hợp lệ.");
      if (!rows(await select(body.departmentId, "SELECT id FROM dbo.departments WHERE id=@id")).length) fail("Không tìm thấy khoa.");
      const result = await new sql.Request(transaction).input("id", sql.Int, body.id)
        .input("department", sql.Int, body.departmentId).input("name", sql.NVarChar(100), body.name.trim())
        .input("profession", sql.NVarChar(20), body.profession).input("active", sql.Bit, body.active)
        .query(body.id
          ? "UPDATE dbo.medpulse_staff SET name=@name,profession=@profession,department_id=@department,active=@active WHERE id=@id"
          : "INSERT INTO dbo.medpulse_staff(name,profession,department_id,active) VALUES(@name,@profession,@department,@active)");
      if (!result.rowsAffected[0]) fail("Không tìm thấy hồ sơ.");
      action = "Cập nhật hồ sơ nhân sự";
      detail = `${body.profession} · khoa #${body.departmentId}`;
    } else if(body.type === "department-policy") {
      if(!validInt(body.id,1,1000)||!validInt(body.admissionRate,0,100)||typeof body.avgStayDays!=="number"||!Number.isFinite(body.avgStayDays)||body.avgStayDays<1||body.avgStayDays>365) fail("Thông số dự báo không hợp lệ");
      const result=await new sql.Request(transaction).input("id",sql.Int,body.id).input("rate",sql.Int,body.admissionRate).input("stay",sql.Decimal(8,2),body.avgStayDays)
        .query("UPDATE dbo.departments SET admission_rate=@rate,avg_stay_days=@stay WHERE id=@id");
      if(!result.rowsAffected[0])fail("Không tìm thấy khoa");
      action="Cập nhật giả định dự báo";detail=`Khoa #${body.id}: nhập viện ${body.admissionRate}%, nằm trung bình ${body.avgStayDays} ngày`;
    } else if(body.type === "supply-policy") {
      if(!validInt(body.id,1,1000)||!validInt(body.minStock,0,1000000)||!validInt(body.leadDays,0,365)||typeof body.dailyUse!=="number"||!Number.isFinite(body.dailyUse)||body.dailyUse<0||body.dailyUse>100000)fail("Định mức vật tư không hợp lệ");
      const result=await new sql.Request(transaction).input("id",sql.Int,body.id).input("min",sql.Int,body.minStock).input("lead",sql.Int,body.leadDays).input("daily",sql.Decimal(12,2),body.dailyUse)
        .query("UPDATE dbo.supplies SET min_stock=@min,lead_days=@lead,daily_use=@daily,updated_at=SYSDATETIME() WHERE id=@id");
      if(!result.rowsAffected[0])fail("Không tìm thấy vật tư");
      action="Cập nhật định mức kho";detail=`Vật tư #${body.id}: tối thiểu ${body.minStock}, dùng/ngày ${body.dailyUse}, giao ${body.leadDays} ngày`;
    } else if(body.type === "maintenance") {
      if(!validInt(body.id,1,1000)||typeof body.date!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(body.date)||Number.isNaN(Date.parse(body.date))||new Date(body.date).toISOString().slice(0,10)!==body.date)fail("Lịch bảo trì không hợp lệ");
      const technician = typeof body.technician === "string" ? body.technician.trim() : "";
      const backupId = body.backupId ?? null;
      if ((body.technician!==undefined&&(!technician||technician.length>100)) || (backupId !== null && (!validInt(backupId,1) || backupId === body.id)))
        fail("Kỹ thuật viên hoặc thiết bị dự phòng không hợp lệ.");
      if (backupId !== null && !rows(await select(backupId, "SELECT id FROM dbo.equipment WITH (UPDLOCK) WHERE id=@id AND status IN (N'Sẵn sàng',N'Đang hoạt động')")).length)
        fail("Thiết bị dự phòng không sẵn sàng.");
      const result=await new sql.Request(transaction).input("id",sql.Int,body.id).input("date",sql.Date,body.date)
        .input("technician",sql.NVarChar(100),technician||null).input("backup",sql.Int,backupId).input("saveBackup",sql.Bit,body.backupId!==undefined)
        .query("UPDATE dbo.equipment SET maintenance_due=@date, maintenance_technician=COALESCE(@technician,maintenance_technician), maintenance_backup_id=CASE WHEN @saveBackup=1 THEN @backup ELSE maintenance_backup_id END WHERE id=@id");
      if(!result.rowsAffected[0])fail("Không tìm thấy thiết bị");
      action="Xác nhận lịch bảo trì";detail=`Thiết bị #${body.id}: ${body.date}, kỹ thuật viên ${technician||"chưa cập nhật"}, dự phòng ${backupId ?? "chưa bố trí"}`;
    } else if(body.type === "decision") {
      if(typeof body.detail!=="string"||!body.detail.trim()||body.detail.length>450)fail("Nội dung quyết định phải từ 1 đến 450 ký tự");
      action="Ghi nhận quyết định DSS";detail=body.detail;
    } else if (body.type === "arrival") {
      const validDate = value => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
        !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
      if (!validDate(body.date)) fail("Ngày tiếp nhận không hợp lệ");
      const save = async (departmentId, date, shift, count, replace) => {
        await new sql.Request(transaction)
          .input("departmentId", sql.Int, departmentId).input("date", sql.Date, date)
          .input("shift", sql.NVarChar(20), shift).input("count", sql.Int, count)
          .input("isDemo", sql.Bit, !replace)
          .input("isActual", sql.Bit, replace)
          .query(`IF EXISTS (SELECT 1 FROM dbo.arrivals WITH (UPDLOCK, HOLDLOCK)
              WHERE department_id=@departmentId AND [date]=@date AND [shift]=@shift)
            BEGIN
              ${replace ? `DELETE FROM dbo.arrivals WHERE department_id=@departmentId AND [date]=@date AND [shift]=@shift;
              INSERT INTO dbo.arrivals (department_id,[date],[shift],[count],is_demo,is_actual) VALUES (@departmentId,@date,@shift,@count,@isDemo,@isActual);` : "SELECT 1;"}
            END
            ELSE INSERT INTO dbo.arrivals (department_id,[date],[shift],[count],is_demo,is_actual) VALUES (@departmentId,@date,@shift,@count,@isDemo,@isActual);`);
      };
      {
        if (!validInt(body.departmentId, 1, 1000) || !validInt(body.count, 0, 100000) ||
            !["Sáng", "Chiều", "Đêm"].includes(body.shift)) fail("Thông tin tiếp nhận không hợp lệ");
        if (!rows(await select(body.departmentId, "SELECT id FROM dbo.departments WHERE id=@id")).length)
          fail("Không tìm thấy khoa");
        await save(body.departmentId, body.date, body.shift, body.count, true);
        action = "Cập nhật tiếp nhận";
        detail = `${body.date} · ${body.shift} · khoa #${body.departmentId}: ${body.count} lượt`;
      }
    } else if (body.type === "beds") {
      if (!validInt(body.id, 1, 1000) || !validInt(body.occupied, 0, 10000))
        fail("Số giường không hợp lệ");
      const department = await readBeds(body.id);
      if (!department || body.occupied > department.beds)
        fail("Không tìm thấy khoa hoặc số giường sử dụng vượt sức chứa");
      const slots = department.bed_slots ? loadSlots(department) : null;
      if (slots) {
        let remaining = body.occupied - department.occupied;
        for (let index = 0; index < slots.length && remaining; index++) {
          if (remaining > 0 && slots[index] === "free") { slots[index] = "occupied"; remaining--; }
          else if (remaining < 0 && slots[index] === "occupied") { slots[index] = "free"; remaining++; }
        }
        if (remaining) fail("Số giường trống sẵn sàng không đủ.");
      }
      await saveSlots(body.id, slots, body.occupied);
      action = "Điều phối giường";
      detail = `${department.name}: ${department.occupied} → ${body.occupied} giường`;

    } else if (body.type === "stock") {
      if (!validInt(body.id, 1, 1000) || !validInt(body.delta, -100000, 100000) || body.delta === 0)
        fail("Số lượng nhập/xuất không hợp lệ");
      const [supply] = rows(await select(body.id,
        "SELECT id, name, unit, stock FROM dbo.supplies WITH (UPDLOCK) WHERE id=@id"));
      if (!supply || supply.stock + body.delta < 0) fail("Không tìm thấy vật tư hoặc không đủ hàng trong kho");
      await new sql.Request(transaction)
        .input("id", sql.Int, body.id).input("delta", sql.Int, body.delta)
        .query("UPDATE dbo.supplies SET stock=stock+@delta, updated_at=SYSDATETIME() WHERE id=@id");
      await recordStock(body.id,body.delta);
      action = body.delta > 0 ? "Nhập kho" : "Xuất kho";
      detail = `${supply.name}: ${body.delta} ${supply.unit}`;

    } else if (body.type === "shift") {
      const requested = body.staffIds;
      if (!validInt(body.id, 0, 100000) || !validInt(body.doctors, 0, 100) || !validInt(body.nurses, 0, 200) ||
          (requested !== undefined && (!Array.isArray(requested) || requested.length > 300 ||
            !requested.every(id => validInt(id, 1)) || new Set(requested).size !== requested.length)))
        fail("Nhân sự ca trực không hợp lệ");
      if (body.id === 0) {
        if (!validInt(body.departmentId, 1, 1000) || !["Sáng", "Chiều", "Đêm"].includes(body.shift) ||
            typeof body.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(body.date) ||
            Number.isNaN(Date.parse(body.date)) || new Date(body.date).toISOString().slice(0, 10) !== body.date)
          fail("Khoa, ngày hoặc ca trực không hợp lệ");
        const [department] = rows(await select(body.departmentId, "SELECT id FROM dbo.departments WHERE id=@id"));
        if (!department) fail("Không tìm thấy khoa");
        const result = await new sql.Request(transaction)
          .input("departmentId", sql.Int, body.departmentId)
          .input("date", sql.Date, body.date)
          .input("shift", sql.NVarChar(20), body.shift)
          .input("doctors", sql.Int, body.doctors)
          .input("nurses", sql.Int, body.nurses)
          .query(`SELECT id FROM dbo.shifts WITH (UPDLOCK, HOLDLOCK)
            WHERE department_id=@departmentId AND [date]=@date AND [shift]=@shift;
            IF NOT EXISTS (SELECT 1 FROM dbo.shifts WHERE department_id=@departmentId AND [date]=@date AND [shift]=@shift)
              INSERT INTO dbo.shifts (department_id, [date], [shift], doctors, nurses)
              OUTPUT INSERTED.id VALUES (@departmentId, @date, @shift, @doctors, @nurses);`);
        body.id = result.recordsets.flat().find(row => row.id)?.id;
        if (!body.id) fail("Không tạo được ca trực", 500);
      }
      const [shift] = rows(await select(body.id,
        "SELECT id, department_id AS departmentId, CONVERT(varchar(10), [date], 23) AS [date], [shift] FROM dbo.shifts WITH (UPDLOCK) WHERE id=@id"));
      if (!shift) fail("Không tìm thấy ca trực");
      const existing = await new sql.Request(transaction).input("shiftId", sql.Int, shift.id)
        .query("SELECT staff_id AS id FROM dbo.medpulse_staff_assignments WHERE shift_id=@shiftId");
      const assigned = new Set(rows(existing).map(row => row.id));
      const ids = requested ?? Array.from(assigned);
      let doctors = body.doctors;
      let nurses = body.nurses;
      if (ids.length) {
        const roster = await new sql.Request(transaction).input("ids", sql.NVarChar(sql.MAX), JSON.stringify(ids))
          .query("SELECT id, profession, department_id AS departmentId, active FROM dbo.medpulse_staff WITH (UPDLOCK) WHERE id IN (SELECT CONVERT(int,[value]) FROM OPENJSON(@ids))");
        if (rows(roster).length !== ids.length || rows(roster).some(person =>
          !assigned.has(person.id) && (!person.active || (body.reinforcement !== true && person.departmentId !== shift.departmentId)))) {
          fail("Chỉ có thể thêm nhân sự đang công tác. Điều động liên khoa cần xác nhận riêng.");
        }
        doctors = rows(roster).filter(person => person.profession === "Bác sĩ").length;
        nurses = ids.length - doctors;
        if (doctors > 100 || nurses > 200) fail("Số người trong ca vượt giới hạn.");
      }
      await new sql.Request(transaction).input("shiftId", sql.Int, shift.id)
        .input("date", sql.Date, shift.date).input("shift", sql.NVarChar(20), shift.shift)
        .input("ids", sql.NVarChar(sql.MAX), JSON.stringify(ids))
        .query(`DELETE FROM dbo.medpulse_staff_assignments WHERE shift_id=@shiftId;
          INSERT INTO dbo.medpulse_staff_assignments (shift_id,staff_id,shift_date,shift_name)
          SELECT @shiftId,CONVERT(int,[value]),@date,@shift FROM OPENJSON(@ids);`)
        .catch(error => {
          if ([2601,2627].includes(error.number)) fail("Có nhân sự đã được xếp vào ca này ở khoa khác.",409);
          throw error;
        });
      await new sql.Request(transaction)
        .input("id", sql.Int, body.id)
        .input("doctors", sql.Int, doctors)
        .input("nurses", sql.Int, nurses)
        .query("UPDATE dbo.shifts SET doctors=@doctors, nurses=@nurses WHERE id=@id");
      action = body.reinforcement === true ? "Phê duyệt điều động nhân sự" : "Điều chỉnh ca trực";
      detail = `${shift.date} · ${shift.shift} · khoa #${shift.departmentId}: ${doctors} BS / ${nurses} ĐD`;

    } else if (body.type === "order") {
      if (!validInt(body.id, 1, 1000) || !validInt(body.quantity, 1, 100000))
        fail("Số lượng đặt mua không hợp lệ");
      const [supply] = rows(await select(body.id,
        "SELECT id, name, unit, unit_price AS unitPrice FROM dbo.supplies WHERE id=@id"));
      if (!supply) fail("Không tìm thấy vật tư");
      await new sql.Request(transaction)
        .input("supplyId", sql.Int, supply.id)
        .input("quantity", sql.Int, body.quantity)
        .input("estimatedCost", sql.BigInt, Math.round(body.quantity * Number(supply.unitPrice)))
        .input("status", sql.NVarChar(40), "Chờ duyệt")
        .query(`INSERT INTO dbo.purchase_orders
          (supply_id, quantity, estimated_cost, status, created_at)
          VALUES (@supplyId, @quantity, @estimatedCost, @status, SYSDATETIME())`);
      action = "Tạo đề xuất mua";
      detail = `${supply.name}: ${body.quantity} ${supply.unit}`;

    } else if (body.type === "approve" || body.type === "receive") {
      const status = body.type === "receive" ? "Đã nhận" : body.status;
      if (!validInt(body.id, 1, 100000) || (body.type === "approve" && !["Đang xử lý", "Hủy"].includes(status)))
        fail("Trạng thái đơn mua không hợp lệ");
      const [order] = rows(await select(body.id,
        "SELECT id, supply_id AS supplyId, quantity, status FROM dbo.purchase_orders WITH (UPDLOCK) WHERE id=@id"));
      if (!order) fail("Không tìm thấy đơn mua");
      if (["Đã nhận", "Hủy"].includes(order.status)) fail("Đơn mua đã kết thúc");
      if (status === "Đang xử lý" && order.status !== "Chờ duyệt") fail("Đề xuất đã được xử lý.", 409);
      if (status === "Đã nhận") {
        if (order.status !== "Đang xử lý") fail("Cần duyệt đề xuất trước khi nhận hàng.", 409);
        await new sql.Request(transaction)
          .input("id", sql.Int, order.supplyId)
          .input("quantity", sql.Int, order.quantity)
          .query("UPDATE dbo.supplies SET stock=stock+@quantity, updated_at=SYSDATETIME() WHERE id=@id");
        await recordStock(order.supplyId,order.quantity);
      }
      await new sql.Request(transaction)
        .input("id", sql.Int, order.id)
        .input("status", sql.NVarChar(40), status)
        .query("UPDATE dbo.purchase_orders SET status=@status WHERE id=@id");
      action = "Cập nhật đơn mua";
      detail = `Đơn #${order.id}: ${status}`;

    } else if (body.type === "equipment-transfer") {
      if (!validInt(body.id,1,1000)||!validInt(body.from,1,1000)||!validInt(body.to,1,1000)||body.from===body.to)
        fail("Phương án điều chuyển thiết bị không hợp lệ.");
      const [destination]=rows(await select(body.to,"SELECT name FROM dbo.departments WHERE id=@id"));
      if (!destination) fail("Không tìm thấy khoa tiếp nhận.");
      const result=await new sql.Request(transaction).input("id",sql.Int,body.id)
        .input("from",sql.Int,body.from).input("to",sql.Int,body.to)
        .query(`UPDATE dbo.equipment SET department_id=@to OUTPUT INSERTED.name WHERE id=@id AND department_id=@from
          AND status=N'Sẵn sàng' AND maintenance_due>DATEADD(day,7,CONVERT(date,DATEADD(hour,7,SYSUTCDATETIME())))`);
      const [device]=rows(result);
      if(!device)fail("Thiết bị không còn sẵn sàng điều chuyển.",409);
      action="Xác nhận điều chuyển thiết bị";
      detail=`${device.name}: khoa #${body.from} → ${destination.name}`;
    } else if (body.type === "equipment") {
      if (!validInt(body.id, 1, 1000) || !validInt(body.utilization, 0, 100) ||
          !["Đang hoạt động", "Sẵn sàng", "Bảo trì", "Đang sửa chữa", "Ngưng hoạt động"].includes(body.status))
        fail("Thông tin thiết bị không hợp lệ");
      const lastMaintenance=body.lastMaintenance??null;
      if (lastMaintenance!==null&&(typeof lastMaintenance!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(lastMaintenance)||Number.isNaN(Date.parse(lastMaintenance))||new Date(lastMaintenance).toISOString().slice(0,10)!==lastMaintenance)) fail("Ngày bảo trì gần nhất không hợp lệ.");
      const [equipment] = rows(await select(body.id,
        "SELECT id, name FROM dbo.equipment WHERE id=@id"));
      if (!equipment) fail("Không tìm thấy thiết bị");
      await new sql.Request(transaction)
        .input("id", sql.Int, body.id)
        .input("utilization", sql.Int, body.utilization)
        .input("status", sql.NVarChar(40), body.status)
        .input("last",sql.Date,lastMaintenance).input("saveLast",sql.Bit,body.lastMaintenance!==undefined)
        .query("UPDATE dbo.equipment SET utilization=@utilization, status=@status, last_maintenance=CASE WHEN @saveLast=1 THEN @last ELSE last_maintenance END WHERE id=@id");
      action = "Cập nhật thiết bị";
      detail = `${equipment.name}: ${body.status}, hiệu suất ${body.utilization}%`;
    } else {
      fail("Thao tác không được hỗ trợ");
    }

    if (["bed-slot","beds","department"].includes(body.type)) await snapshotBeds(body.id);

    await new sql.Request(transaction)
      .input("action", sql.NVarChar(120), action)
      .input("detail", sql.NVarChar(500), detail)
      .input("actor", sql.VarChar(50), actor)
      .query("INSERT INTO dbo.activities (action, detail, actor, created_at) VALUES (@action, @detail, @actor, SYSDATETIME())");
    await transaction.commit();
    return action;
  } catch (error) {
    try { await transaction.rollback(); } catch (rollbackError) {
      console.error("[SQL rollback]", rollbackError);
    }
    throw error;
  }
}

app.post("/api/state", auth.requireUser, async (request, response) => {
  try {
    if (!access[request.user.role].actions.includes(request.body?.type))
      fail("Bạn không có quyền thực hiện thao tác này.", 403);
    const action = await updateState(request.body || {}, request.user.username);
    response.json({ ok: true, action });
  } catch (error) {
    sendError(response, error);
  }
});

sql.connect(config)
  .then(async (pool) => {
    // Existing rows have unknown provenance and are preserved as non-demo.
    await pool.request().query(`IF COL_LENGTH('dbo.arrivals', 'is_demo') IS NULL
      ALTER TABLE dbo.arrivals ADD is_demo bit NOT NULL
      CONSTRAINT DF_arrivals_is_demo DEFAULT (0) WITH VALUES;`);
    await pool.request().query(`IF COL_LENGTH('dbo.arrivals', 'is_actual') IS NULL
      ALTER TABLE dbo.arrivals ADD is_actual bit NOT NULL
      CONSTRAINT DF_arrivals_is_actual DEFAULT (0) WITH VALUES;`);
    await pool.request().query(`IF COL_LENGTH('dbo.departments', 'bed_slots') IS NULL
      ALTER TABLE dbo.departments ADD bed_slots nvarchar(max) NULL;`);
    await pool.request().query(`IF COL_LENGTH('dbo.activities', 'actor') IS NULL
      ALTER TABLE dbo.activities ADD actor varchar(50) NULL;`);
    await pool.request().query(`IF OBJECT_ID('dbo.medpulse_settings','U') IS NULL
      CREATE TABLE dbo.medpulse_settings (
        id int PRIMARY KEY CHECK (id=1), bed_warning int NOT NULL, bed_critical int NOT NULL, history_days int NOT NULL);
      IF NOT EXISTS (SELECT 1 FROM dbo.medpulse_settings WHERE id=1)
        INSERT INTO dbo.medpulse_settings (id,bed_warning,bed_critical,history_days) VALUES (1,85,95,14);
      IF OBJECT_ID('dbo.medpulse_staff','U') IS NULL
        CREATE TABLE dbo.medpulse_staff (
          id int IDENTITY PRIMARY KEY, name nvarchar(100) NOT NULL, profession nvarchar(20) NOT NULL,
          department_id int NOT NULL REFERENCES dbo.departments(id), active bit NOT NULL);
      IF OBJECT_ID('dbo.medpulse_staff_assignments','U') IS NULL
        CREATE TABLE dbo.medpulse_staff_assignments (
          shift_id int NOT NULL REFERENCES dbo.shifts(id), staff_id int NOT NULL REFERENCES dbo.medpulse_staff(id),
          shift_date date NOT NULL, shift_name nvarchar(20) NOT NULL,
          PRIMARY KEY (shift_id,staff_id), UNIQUE (staff_id,shift_date,shift_name));`);
    await pool.request().query(`IF COL_LENGTH('dbo.medpulse_settings','safety_days') IS NULL
      ALTER TABLE dbo.medpulse_settings ADD safety_days int NOT NULL DEFAULT (4);
      IF COL_LENGTH('dbo.medpulse_settings','refresh_minutes') IS NULL
      ALTER TABLE dbo.medpulse_settings ADD refresh_minutes int NOT NULL DEFAULT (5);
      IF COL_LENGTH('dbo.equipment','maintenance_technician') IS NULL
      ALTER TABLE dbo.equipment ADD maintenance_technician nvarchar(100) NULL,
        maintenance_backup_id int NULL REFERENCES dbo.equipment(id), last_maintenance date NULL;`);
    await pool.request().query(`IF OBJECT_ID('dbo.medpulse_bed_history','U') IS NULL
      CREATE TABLE dbo.medpulse_bed_history (department_id int NOT NULL REFERENCES dbo.departments(id),
        snapshot_date date NOT NULL,beds int NOT NULL,occupied int NOT NULL,
        PRIMARY KEY (department_id,snapshot_date));
      IF OBJECT_ID('dbo.medpulse_stock_history','U') IS NULL
      CREATE TABLE dbo.medpulse_stock_history (id int IDENTITY PRIMARY KEY,supply_id int NOT NULL REFERENCES dbo.supplies(id),
        movement_date date NOT NULL,delta int NOT NULL,balance int NOT NULL);`);
    await auth.initialize(pool);
    app.listen(PORT, HOST, () => {
      console.log("✅ MedPulse SQL Server API đã kết nối thành công!");
      console.log(`    Server: ${config.server} | Database: ${config.database}`);
      console.log(`    Mở: http://${HOST}:${PORT}/api/state`);
    });
  })
  .catch((error) => {
    console.error("❌ Không thể khởi động SQL Server API:", error.message);
    process.exitCode = 1;
  });

process.on("SIGINT", async () => {
  await sql.close();
  process.exit(0);
});
