export const bedLabels = { occupied:"Đang sử dụng", free:"Trống", cleaning:"Đang vệ sinh / Chờ", locked:"Khóa sửa chữa" } as const;
export type BedStatus = keyof typeof bedLabels;
export const freeBeds = (department:Department) =>
  department.bedSlots?.filter(status=>status==="free").length ?? department.beds-department.occupied;
export type Department = { id:number; name:string; shortName:string; color:string; beds:number; occupied:number; doctors:number; nurses:number; avgStayDays:number; admissionRate:number; bedSlots?:BedStatus[]|null };
export type Arrival = { id:number; departmentId:number; date:string; shift:string; count:number; isDemo?:boolean; isActual?:boolean };
export const actualState = (state:State):State => ({...state,arrivals:state.arrivals.filter(row=>row.isActual===true&&!row.isDemo)});
export type Supply = { id:number; sku:string; name:string; category:string; unit:string; stock:number; minStock:number; dailyUse:number; leadDays:number; unitPrice:number; supplier:string; updatedAt:string };
export type StaffShift = { id:number; departmentId:number; date:string; shift:string; doctors:number; nurses:number };
export type Equipment = { id:number; code:string; name:string; departmentId:number; utilization:number; status:string; maintenanceDue:string; technician?:string|null; backupId?:number|null; lastMaintenance?:string|null };
export type PurchaseOrder = { id:number; supplyId:number; quantity:number; estimatedCost:number; status:string; createdAt:string };
export type Activity = { id:number; action:string; detail:string; createdAt:string; actor?:string|null };
export type Settings = { bedWarning:number; bedCritical:number; historyDays:number; safetyDays?:number; refreshMinutes?:number };
export const defaultSettings:Settings = { bedWarning:85, bedCritical:95, historyDays:14, safetyDays:4, refreshMinutes:5 };
export type StaffProfile = { id:number; name:string; profession:string; departmentId:number; active:boolean };
export type State = { seeded:boolean; departments:Department[]; arrivals:Arrival[]; supplies:Supply[]; shifts:StaffShift[]; equipment:Equipment[]; orders:PurchaseOrder[]; activities:Activity[]; settings?:Settings; bedHistory?:{departmentId:number;date:string;beds:number;occupied:number}[]; stockHistory?:{id:number;supplyId:number;date:string;delta:number;balance:number}[]; staffProfiles?:StaffProfile[]; staffAssignments?:{shiftId:number;staffId:number}[] };
export type Risk = "critical" | "warning" | "stable";

export const fmt = (n:number) => new Intl.NumberFormat("vi-VN").format(Math.round(n));
export const money = (n:number) => new Intl.NumberFormat("vi-VN", { style:"currency", currency:"VND", maximumFractionDigits:0 }).format(Math.round(n));
export const pct = (part:number, total:number) => total ? Math.round(part / total * 100) : 0;
export const localToday = (offset=0) => {
  const d = new Date(); d.setUTCDate(d.getUTCDate() + offset);
  return new Intl.DateTimeFormat("en-CA", { timeZone:"Asia/Ho_Chi_Minh", year:"numeric", month:"2-digit", day:"2-digit" }).format(d);
};
export const prettyDate = (s:string) => {
  const d = new Date(s + "T12:00:00Z");
  return Number.isNaN(d.getTime()) ? s : new Intl.DateTimeFormat("vi-VN", { day:"2-digit", month:"2-digit" }).format(d);
};

export function arrivalsByDay(state: State) {
  const sums = new Map<string,number>();
  state.arrivals.filter(r=>r.date>=localToday(-13)&&r.date<=localToday()).forEach(r => sums.set(r.date, (sums.get(r.date) || 0) + r.count));
  return [...sums.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([date,count])=>({date, label:prettyDate(date), count}));
}
export function departmentSeries(state:State, id:number) {
  const sums = new Map<string,number>();
  const start=localToday(1-(state.settings??defaultSettings).historyDays);
  state.arrivals.filter(r=>r.departmentId===id&&r.date>=start&&r.date<=localToday()).forEach(r=>sums.set(r.date,(sums.get(r.date)||0)+r.count));
  return [...sums.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([date,count])=>({date,count}));
}
export function forecast(state:State, departmentId:number, dayOffset=1) {
  const rows = departmentSeries(state, departmentId);
  const recent = rows.slice(-3);
  const prev = rows.slice(-10,-3);
  const average = (arr:{count:number}[]) => arr.length ? arr.reduce((a,b)=>a+b.count,0)/arr.length : 0;
  const baseline = average(recent)*0.65 + average(prev.length?prev:recent)*0.35;
  const nextWeekday = new Date(localToday(dayOffset)+"T12:00:00Z").getUTCDay();
  const seasonal = [0.94,1.07,1.03,1.02,1.05,1.08,0.96][nextWeekday];
  return Math.max(0,Math.round(baseline*seasonal));
}
export function projectedOccupancy(state:State, d:Department) {
  const admitted = Math.round(forecast(state,d.id)*d.admissionRate/100);
  const discharged = Math.round(d.occupied/d.avgStayDays);
  return Math.max(0,d.occupied+admitted-discharged);
}
export function bedRisk(n:number,settings=defaultSettings):Risk { return n>=settings.bedCritical?"critical":n>=settings.bedWarning?"warning":"stable"; }
export function supplyDays(s:Supply) { return s.dailyUse>0?s.stock/s.dailyUse:999; }
export function reorderQty(s:Supply,bufferDays=5) { return Math.max(0,Math.ceil(s.dailyUse*(s.leadDays+bufferDays)-s.stock)); }
export function supplyRisk(s:Supply,safetyDays=4):Risk { return supplyDays(s)<s.leadDays || s.stock<s.minStock ? "critical" : supplyDays(s)<=s.leadDays+safetyDays ? "warning" : "stable"; }
export function shiftRequirement(state:State, shift:StaffShift, multiplier=1, dailyBaseline?:number) {
  const dept = state.departments.find(d=>d.id===shift.departmentId);
  const baseline=state.arrivals.filter(row=>row.departmentId===shift.departmentId&&row.date===shift.date&&row.shift===shift.shift);
  const newArrivals = baseline.length ? baseline.reduce((sum,row)=>sum+row.count,0)*multiplier : (dailyBaseline??forecast(state,shift.departmentId))*multiplier*({Sáng:0.46,Chiều:0.35,Đêm:0.19}[shift.shift as "Sáng"|"Chiều"|"Đêm"]||0.33);
  const patients = Math.round(newArrivals);
  const doctorQuota = dept?.id===6?6:12, nurseQuota = dept?.id===6?3:6;
  const doctors = Math.ceil(patients/doctorQuota), nurses = Math.ceil(patients/nurseQuota);
  return {patients,doctors,nurses,doctorQuota,nurseQuota,doctorGap:Math.max(0,doctors-shift.doctors),nurseGap:Math.max(0,nurses-shift.nurses)};
}
export const equipmentStatus = (equipment:Equipment) => {
  if (["Bảo trì","Ngưng hoạt động","Đang sửa chữa"].includes(equipment.status)) return "Đang sửa chữa";
  if (equipment.maintenanceDue<=localToday(7)) return "Sắp đến hạn bảo trì";
  return equipment.status;
};
export function analytics(state:State) {
  const beds = state.departments.reduce((x,d)=>x+d.beds,0);
  const occupied = state.departments.reduce((x,d)=>x+d.occupied,0);
  const today = localToday();
  const arrivalsToday = state.arrivals.filter(a=>a.date===today).reduce((x,a)=>x+a.count,0);
  const supplyAlerts = state.supplies.filter(s=>supplyRisk(s,state.settings?.safetyDays)!=="stable");
  const bedAlerts = state.departments.filter(d=>bedRisk(pct(d.occupied,d.beds),state.settings)!=="stable");
  const projectedBeds = state.departments.reduce((x,d)=>x+Math.min(projectedOccupancy(state,d),d.beds),0);
  const staffGap = staffPlan(state,localToday(1)).reduce((n,s)=>{const r=shiftRequirement(state,s); return n+r.doctorGap+r.nurseGap},0);
  const equipmentAlerts = state.equipment.filter(e=>["Đang sửa chữa","Sắp đến hạn bảo trì"].includes(equipmentStatus(e))||e.utilization>=90);
  return {beds,occupied,occupancy:pct(occupied,beds),arrivalsToday,supplyAlerts,bedAlerts,projectedBeds,staffGap,equipmentAlerts};
}
export type Decision = {key:string;level:Risk;title:string;detail:string;action:string;section:string};
export function staffPlan(state:State,date:string):StaffShift[]{
  return state.departments.flatMap(d=>["Sáng","Chiều","Đêm"].map(shift=>state.shifts.find(s=>s.departmentId===d.id&&s.date===date&&s.shift===shift)??{id:0,departmentId:d.id,date,shift,doctors:0,nurses:0}));
}
export function decisions(state:State):Decision[] {
  const items:Decision[] = [];
  state.departments.forEach(d=>{
    const projected=projectedOccupancy(state,d),rate=pct(projected,d.beds);
    const current=pct(d.occupied,d.beds);
    const risk=bedRisk(Math.max(rate,current),state.settings);
    if (risk!=="stable") items.push({key:"bed"+d.id,level:risk,title:`Nguy cơ quá tải · ${d.name}`,detail:`Hiện tại ${d.occupied}/${d.beds} giường (${current}%). Dự kiến ngày mai ${projected}/${d.beds} giường (${rate}%).`,action:"Xem điều phối giường",section:"beds"});
  });
  state.supplies.forEach(s=>{
    const risk=supplyRisk(s,state.settings?.safetyDays);
    if (risk!=="stable") items.push({key:"stock"+s.id,level:risk,title:`Cần bổ sung · ${s.name}`,detail:`Đủ dùng khoảng ${supplyDays(s).toFixed(1)} ngày; thời gian cung ứng ${s.leadDays} ngày. Đề xuất mua ${fmt(reorderQty(s,state.settings?.safetyDays))} ${s.unit}.`,action:"Lập đề xuất mua",section:"inventory"});
  });
  const shortages=staffPlan(state,localToday(1)).map(s=>({s,r:shiftRequirement(state,s)})).filter(({r})=>r.doctorGap+r.nurseGap>0);
  if (shortages.length) {
    const first=shortages.sort((a,b)=>(b.r.doctorGap+b.r.nurseGap)-(a.r.doctorGap+a.r.nurseGap))[0];
    const dep=state.departments.find(d=>d.id===first.s.departmentId);
    items.push({key:"staff",level:"warning",title:"Thiếu nhân sự ca dự kiến",detail:`Ca ${first.s.shift.toLowerCase()} · ${dep?.name}: thiếu ${first.r.doctorGap} bác sĩ, ${first.r.nurseGap} điều dưỡng so với quy tắc mô phỏng.`,action:"Xem lịch trực",section:"staff"});
  }
  state.equipment.filter(e=>["Đang sửa chữa","Sắp đến hạn bảo trì"].includes(equipmentStatus(e)) || e.utilization>=90).forEach(e=>items.push({key:"eq"+e.id,level:equipmentStatus(e)==="Đang sửa chữa"||e.maintenanceDue<localToday()?"critical":"warning",title:`Thiết bị · ${e.name}`,detail:`${e.status} · mức sử dụng ${e.utilization}% · hạn bảo trì ${e.maintenanceDue}.`,action:"Xem thiết bị",section:"equipment"}));
  return items.sort((a,b)=>(a.level==="critical"?0:1)-(b.level==="critical"?0:1));
}
export function downloadCsv(filename:string, rows:(string|number)[][]) {
  const content="\uFEFF"+rows.map(r=>r.map(v=>`"${String(v).replaceAll('"','""')}"`).join(",")).join("\r\n");
  const url=URL.createObjectURL(new Blob([content],{type:"text/csv;charset=utf-8;"}));
  const a=document.createElement("a");a.href=url;a.download=filename;a.click();URL.revokeObjectURL(url);
}
