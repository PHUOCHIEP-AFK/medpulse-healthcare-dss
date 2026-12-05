"use client";
import { useState } from "react";
import { ClipboardList, Check, LoaderCircle } from "lucide-react";
import { fmt, localToday, type State } from "../lib/dss";

export function ReceptionEntry({state,initialDate,mutate}:{state:State;initialDate:string;mutate?:(body:Record<string,unknown>)=>Promise<boolean>}){
  const [departmentId,setDepartmentId]=useState(String(state.departments[0]?.id??""));
  const [date,setDate]=useState(initialDate>localToday()?localToday():initialDate),[shift,setShift]=useState("Sáng");
  const [count,setCount]=useState<string|null>(null),[busy,setBusy]=useState(false),[saved,setSaved]=useState(false),[failed,setFailed]=useState(false);
  const unknownCount=state.arrivals.filter(row=>!row.isActual&&!row.isDemo).length;
  const arrivals=state.arrivals.filter(row=>row.isActual===true&&!row.isDemo&&row.date===date);
  const departmentArrivals=arrivals.filter(row=>row.departmentId===Number(departmentId));
  const rows=departmentArrivals.filter(row=>row.shift===shift);
  const current=rows.reduce((sum,row)=>sum+row.count,0);
  const total=arrivals.reduce((sum,row)=>sum+row.count,0);
  return <section className="reception-card" aria-labelledby="reception-title">
    <div className="reception-heading"><span className="reception-icon"><ClipboardList size={22}/></span><div><span className="workbench-eyebrow">DỮ LIỆU VẬN HÀNH</span><h2 id="reception-title">{mutate?"Ghi nhận tiếp nhận thực tế":"Lượt tiếp nhận thực tế"}</h2><p>{mutate?"Nhập tổng lượt thực tế của khoa và ca đã chọn.":"Xem số lượt thực tế theo khoa và ngày."}</p></div><div className="reception-total"><span>Tổng lượt ngày đã chọn</span><strong>{fmt(total)} <small>lượt</small></strong></div></div>
    <form className="reception-form" onSubmit={async event=>{event.preventDefault();if(!mutate)return;setBusy(true);setSaved(false);setFailed(false);try{const ok=await mutate({type:"arrival",departmentId:Number(departmentId),date,shift,count:Number(count??current)});if(ok){setCount(null);setSaved(true)}else setFailed(true);}finally{setBusy(false)}}}>
      <fieldset disabled={busy}>
        <label className="form-field">Chuyên khoa<select required value={departmentId} onChange={event=>{setDepartmentId(event.target.value);setCount(null);setSaved(false);setFailed(false)}}>{state.departments.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
        <label className="form-field">Ngày tiếp nhận<input required type="date" max={localToday()} value={date} onChange={event=>{setDate(event.target.value);setCount(null);setSaved(false);setFailed(false)}}/></label>
        {mutate&&<><label className="form-field">Ca tiếp nhận<select value={shift} onChange={event=>{setShift(event.target.value);setCount(null);setSaved(false);setFailed(false)}}>{["Sáng","Chiều","Đêm"].map(value=><option key={value}>{value}</option>)}</select></label>
        <label className="form-field">Tổng lượt thực tế<input required type="number" min="0" max="100000" value={count??current} onChange={event=>{setCount(event.target.value);setSaved(false);setFailed(false)}}/></label>
        <button className="btn-primary" disabled={!departmentId}>{busy?<LoaderCircle size={16} className="spin"/>:<Check size={16}/>} {busy?"Đang lưu…":"Lưu tiếp nhận"}</button></>}
      </fieldset>
    </form>
    {mutate&&<div className="reception-foot"><p role="status">{saved?"Đã lưu. Số liệu tổng quan đã được cập nhật.":`${rows.length?`Đã lưu ${fmt(current)} lượt cho ca này.`:"Ca này chưa có dữ liệu."} Số nhập sẽ thay thế tổng lượt của ca, không cộng thêm.`}</p></div>}
    {failed&&<p className="med-auth-alert" role="alert">Chưa xác nhận được số lượt đã lưu. Kiểm tra lại bảng trước khi thử lại.</p>}
    <div className="table-scroll"><table className="data-table"><thead><tr><th scope="col">Ca tiếp nhận</th><th scope="col">Lượt đã ghi nhận</th></tr></thead><tbody>{["Sáng","Chiều","Đêm"].map(value=>{
      const entries=departmentArrivals.filter(row=>row.shift===value);
      return <tr key={value}><th scope="row">{value}</th><td>{entries.length?fmt(entries.reduce((sum,row)=>sum+row.count,0)):"Chưa ghi nhận"}</td></tr>;
    })}</tbody></table></div>
    {unknownCount>0&&<p className="reception-foot">Có {unknownCount} bản ghi cũ chưa rõ nguồn, chưa cộng vào số thực tế. Nhập lại tổng lượt đúng cho từng khoa/ngày/ca để xác nhận dữ liệu thực tế.</p>}
  </section>;
}
