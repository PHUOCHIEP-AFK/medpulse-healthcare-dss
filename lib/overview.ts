import type { State } from "./dss";
export type Period="day"|"week"|"month"|"year";
const iso=(date:Date)=>date.toISOString().slice(0,10);
export function periodBounds(period:Period,anchor:string){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(anchor)||Number.isNaN(Date.parse(anchor)))throw new Error("Ngày không hợp lệ");
  const start=new Date(`${anchor}T12:00:00Z`);
  if(iso(start)!==anchor)throw new Error("Ngày không hợp lệ");
  if(period==="week")start.setUTCDate(start.getUTCDate()-(start.getUTCDay()+6)%7);
  if(period==="month")start.setUTCDate(1);
  if(period==="year"){start.setUTCMonth(0,1)}
  const end=new Date(start);
  if(period==="week")end.setUTCDate(end.getUTCDate()+6);
  if(period==="month"){end.setUTCMonth(end.getUTCMonth()+1,0)}
  if(period==="year")end.setUTCMonth(11,31);
  return {start:iso(start),end:iso(end),days:Math.round((end.getTime()-start.getTime())/86400000)+1};
}
export function shiftPeriod(period:Period,anchor:string,direction:number){
  const {start}=periodBounds(period,anchor);const date=new Date(`${start}T12:00:00Z`);
  if(period==="day"||period==="week")date.setUTCDate(date.getUTCDate()+direction*(period==="week"?7:1));
  if(period==="month")date.setUTCMonth(date.getUTCMonth()+direction);
  if(period==="year")date.setUTCFullYear(date.getUTCFullYear()+direction);
  return iso(date);
}
export function overviewSummary(state:State,period:Period,anchor:string){
  const bounds=periodBounds(period,anchor);
  const rows=state.arrivals.filter(row=>row.isActual===true&&!row.isDemo&&row.date>=bounds.start&&row.date<=bounds.end);
  const total=rows.reduce((sum,row)=>sum+row.count,0);
  const coveredDays=new Set(rows.map(row=>row.date)).size;
  const byShift=["Sáng","Chiều","Đêm"].map(shift=>({shift,count:rows.filter(row=>row.shift===shift).reduce((sum,row)=>sum+row.count,0)}));
  const series: {label:string;count:number|null}[]=[];
  if(period==="day")for(const row of byShift)series.push({label:row.shift,count:rows.some(r=>r.shift===row.shift)?row.count:null});
  else if(period==="year")for(let month=1;month<=12;month++){
    const list=rows.filter(row=>Number(row.date.slice(5,7))===month);
    series.push({label:`Tháng ${month}`,count:list.length?list.reduce((sum,row)=>sum+row.count,0):null});
  }else for(let i=0;i<bounds.days;i++){
    const date=new Date(`${bounds.start}T12:00:00Z`);date.setUTCDate(date.getUTCDate()+i);
    const key=iso(date),list=rows.filter(row=>row.date===key);
    series.push({label:`${key.slice(8,10)}/${key.slice(5,7)}`,count:list.length?list.reduce((sum,row)=>sum+row.count,0):null});
  }
  const departments=state.departments.map(department=>({name:department.name,id:department.id,count:rows.filter(row=>row.departmentId===department.id).reduce((sum,row)=>sum+row.count,0),records:rows.filter(row=>row.departmentId===department.id).length}));
  return {...bounds,rows,total,coveredDays,byShift,series,departments};
}
