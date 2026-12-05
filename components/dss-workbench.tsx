"use client";
import { useState } from "react";
import { SlidersHorizontal, Lightbulb, History, CheckCircle2, ArrowRight } from "lucide-react";
import { Panel } from "./dss-ui";
import { decisions, downloadCsv, equipmentStatus, freeBeds, forecast, localToday, money, pct, projectedOccupancy, reorderQty, shiftRequirement, supplyDays, type State } from "../lib/dss";

type Props={section:string;state:State;can:(action:string)=>boolean;mutate:(body:Record<string,unknown>)=>Promise<boolean>};
export function DssWorkbench({section,state,mutate,can}:Props){
  const [tab,setTab]=useState("operations");
  const [dept,setDept]=useState(String(state.departments[0]?.id??""));
  const [supply,setSupply]=useState(String(state.supplies[0]?.id??""));
  const [equipment,setEquipment]=useState(String(state.equipment[0]?.id??""));
  const [date,setDate]=useState(localToday(1));
  const [draft,setDraft]=useState<Record<string,string>>({});
  const [pending,setPending]=useState(false),[message,setMessage]=useState("");
  const [budget,setBudget]=useState(10000000);
  const d=state.departments.find(d=>String(d.id)===dept),s=state.supplies.find(s=>String(s.id)===supply),e=state.equipment.find(e=>String(e.id)===equipment);
  const today=localToday();
  const transferTargets=state.departments.filter(dep=>dep.id!==e?.departmentId).flatMap(dep=>{
    const actual=state.arrivals.filter(row=>row.departmentId===dep.id&&row.date===today);
    if(!actual.length)return [];
    return [{dep,increase:forecast(state,dep.id)-actual.reduce((sum,row)=>sum+row.count,0)}];
  }).filter(row=>row.increase>0).sort((a,b)=>b.increase-a.increase);
  const target=transferTargets.find(row=>String(row.dep.id)===draft.destination)??transferTargets[0];
  const send=async(body:Record<string,unknown>)=>{setPending(true);setMessage("");try{const ok=await mutate(body);if(ok)setMessage("Đã lưu và cập nhật số liệu.");return ok;}finally{setPending(false)}};
  const value=(key:string,fallback:number)=>Number(draft[key]??fallback);
  const field=(key:string,label:string,fallback:number,min:number,max:number,step=1)=><label className="form-field">{label}<input required type="number" min={min} max={max} step={step} value={draft[key]??fallback} onChange={event=>setDraft({...draft,[key]:event.target.value})}/></label>;
  const departmentSelect=<label className="form-field">Chuyên khoa<select value={dept} onChange={event=>{setDept(event.target.value);setDraft({})}}>{state.departments.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></label>;
  const save=<button className="btn-primary" disabled={pending}>{pending?"Đang lưu…":"Xác nhận lưu"}</button>;
  const log=(detail:string)=>send({type:"decision",detail});
  const recommendations=decisions(state).filter(item=>section==="forecast"||item.section===section);
  const exportRows=(name:string,rows:(string|number)[][])=>downloadCsv(`${name}-${localToday()}.csv`,rows);
  const shifts=state.departments.flatMap(dep=>["Sáng","Chiều","Đêm"].map(shift=>state.shifts.find(row=>row.departmentId===dep.id&&row.date===date&&row.shift===shift)??{id:0,departmentId:dep.id,date,shift,doctors:0,nurses:0}));
  const needs=shifts.map(shift=>({...shift,...shiftRequirement(state,shift)}));
  const purchase=state.supplies.map(item=>({item,quantity:Math.max(0,reorderQty(item,state.settings?.safetyDays)-state.orders.filter(o=>o.supplyId===item.id&&!["Đã nhận","Hủy"].includes(o.status)).reduce((sum,o)=>sum+o.quantity,0))})).filter(row=>row.quantity>0).sort((a,b)=>supplyDays(a.item)-supplyDays(b.item));
  let available=budget;
  const allocation=purchase.map(row=>{const quantity=row.item.unitPrice>0?Math.min(row.quantity,Math.floor(available/row.item.unitPrice)):row.quantity;available-=quantity*row.item.unitPrice;return {...row,allocated:quantity}});
  return <section className="decision-center">
    <div className="decision-center-heading"><span className="reception-icon"><SlidersHorizontal size={23}/></span><div><span className="workbench-eyebrow">KHÔNG GIAN ĐIỀU HÀNH</span><h2>Trung tâm nghiệp vụ & hỗ trợ quyết định</h2><p>Điều chỉnh nguồn lực, so sánh phương án và theo dõi quyết định trong một nơi.</p></div></div>
    <div className="decision-tabs" role="tablist" aria-label="Công cụ hỗ trợ quyết định">{[{id:"operations",label:"Công cụ nghiệp vụ",icon:SlidersHorizontal,count:null},{id:"recommendations",label:"Khuyến nghị DSS",icon:Lightbulb,count:recommendations.length},{id:"history",label:"Lịch sử quyết định",icon:History,count:state.activities.length}].map(({id,label,icon:Icon,count})=><button key={id} id={`tab-${section}-${id}`} role="tab" aria-selected={tab===id} aria-controls={`panel-${section}-${id}`} tabIndex={tab===id?0:-1} onKeyDown={event=>{if(event.key==="ArrowRight"||event.key==="ArrowLeft"){event.preventDefault();const ids=["operations","recommendations","history"];const next=ids[(ids.indexOf(id)+(event.key==="ArrowRight"?1:2))%3];setTab(next);document.getElementById(`tab-${section}-${next}`)?.focus()}}} className={tab===id?"selected":""} onClick={()=>setTab(id)}><Icon size={17}/>{label}{count!==null&&<span>{count}</span>}</button>)}</div>
    <div hidden={tab!=="operations"} role="tabpanel" id={`panel-${section}-operations`} aria-labelledby={`tab-${section}-operations`}>
    <Panel title="Thiết lập & phân tích phương án" subtitle="Kiểm tra các thông số trước khi xác nhận lưu thay đổi.">
      <div className="decision-steps"><span><b>1</b> Chọn dữ liệu</span><ArrowRight size={14}/><span><b>2</b> Xem phương án</span><ArrowRight size={14}/><span><b>3</b> Xác nhận lưu</span></div>
      <div className="dss-workbench">
      {section==="beds"&&d&&<>
        <div><h3>Khoa cần xem xét</h3>{departmentSelect}<p>Đang dùng {d.occupied}/{d.beds} giường. Dự kiến {projectedOccupancy(state,d)} giường ngày mai.</p></div>
        <div><h3>Phương án giảm tải</h3>{state.departments.filter(dep=>dep.id!==d.id&&freeBeds(dep)>0).sort((a,b)=>pct(a.occupied,a.beds)-pct(b.occupied,b.beds)).map(dep=><p key={dep.id}>{dep.name}: {freeBeds(dep)} giường trống · {pct(dep.occupied,dep.beds)}% công suất.</p>)}<button className="btn-outline" onClick={()=>exportRows("tai-giuong",[["Khoa","Sức chứa","Đang dùng","Ngày mai"],...state.departments.map(dep=>[dep.name,dep.beds,dep.occupied,projectedOccupancy(state,dep)])])}>Xuất chi tiết giường CSV</button></div>
      </>}
      {section==="staff"&&<>
        <div><h3>Nhu cầu theo ngày và ca</h3><label className="form-field">Ngày phân tích<input type="date" value={date} onChange={event=>{if(event.target.value)setDate(event.target.value)}}/></label><p>{shifts.filter(row=>row.id>0).length}/{shifts.length} ca đã phân công.</p><p>Cần {needs.reduce((sum,row)=>sum+row.doctors,0)} lượt bác sĩ và {needs.reduce((sum,row)=>sum+row.nurses,0)} lượt điều dưỡng theo ca.</p><p>Thiếu {needs.reduce((sum,row)=>sum+row.doctorGap,0)} vị trí bác sĩ, {needs.reduce((sum,row)=>sum+row.nurseGap,0)} vị trí điều dưỡng.</p><p className="field-hint">Đây là vị trí theo ca, không phải số nhân viên duy nhất. Dự báo nhu cầu dùng mô hình ngày mai; ngày khác dùng cùng giả định cơ sở.</p><button className="btn-outline" onClick={()=>exportRows("nhu-cau-ca",[["Khoa","Ngày","Ca","Bác sĩ cần","Điều dưỡng cần","Thiếu BS","Thiếu ĐD"],...needs.map(row=>[state.departments.find(dep=>dep.id===row.departmentId)?.name??"",date,row.shift,row.doctors,row.nurses,row.doctorGap,row.nurseGap])])}>Xuất kế hoạch nhân sự</button></div>
        <div><h3>Đề xuất cần người quản lý duyệt</h3><p>Ưu tiên ca có khoảng thiếu lớn nhất.</p>{needs.filter(row=>row.doctorGap+row.nurseGap>0).sort((a,b)=>b.doctorGap+b.nurseGap-a.doctorGap-a.nurseGap).slice(0,5).map(row=><p key={`${row.departmentId}-${row.shift}`}>{state.departments.find(dep=>dep.id===row.departmentId)?.name} · {row.shift}: bổ sung {row.doctorGap} BS / {row.nurseGap} ĐD.</p>)}</div>
      </>}
      {section==="inventory"&&s&&<>
        {can("supply-policy")&&<form onSubmit={event=>{event.preventDefault();void send({type:"supply-policy",id:s.id,minStock:value("minStock",s.minStock),dailyUse:value("dailyUse",s.dailyUse),leadDays:value("leadDays",s.leadDays)})}}><h3>Thiết lập định mức cung ứng</h3><label className="form-field">Vật tư<select value={supply} onChange={event=>{setSupply(event.target.value);setDraft({})}}>{state.supplies.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>{field("minStock","Tồn tối thiểu",s.minStock,0,1000000)}{field("dailyUse","Tiêu thụ trung bình/ngày",s.dailyUse,0,100000,.01)}{field("leadDays","Thời gian giao hàng (ngày)",s.leadDays,0,365)}{save}</form>}
        <div><h3>Ưu tiên mua theo ngân sách</h3><label className="form-field">Ngân sách dự kiến (VNĐ)<input type="number" min="0" max="1000000000000" value={budget} onChange={event=>setBudget(Math.max(0,Number(event.target.value)))}/></label><p>Ưu tiên vật tư còn ít ngày sử dụng; trừ số lượng đơn mua đang xử lý. Còn lại: {money(available)}.</p>{allocation.map(row=><p key={row.item.id}>{row.item.name}: cần {row.quantity}, ngân sách đáp ứng {row.allocated} {row.item.unit}.</p>)}<button className="btn-outline" disabled={pending} onClick={()=>void log(`Phương án mua: ngân sách ${budget} VNĐ; dự chi ${budget-available} VNĐ; ${allocation.filter(row=>row.allocated>0).length} vật tư. Chưa tạo đơn mua.`)}>Ghi nhận phương án mua</button><p className="field-hint">Dùng nút tạo đề xuất trong bảng kho để lập đơn; phương án ngân sách chưa tự đặt hàng.</p></div>
      </>}
      {section==="equipment"&&e&&<>
        {can("maintenance")&&<form onSubmit={event=>{event.preventDefault();void send({type:"maintenance",id:e.id,date:draft.maintenance??e.maintenanceDue,technician:draft.technician??e.technician??"",backupId:Number(draft.backupId??e.backupId??0)||null})}}><h3>Lập lịch bảo trì</h3><label className="form-field">Thiết bị<select value={equipment} onChange={event=>{setEquipment(event.target.value);setDraft({})}}>{state.equipment.map(item=><option key={item.id} value={item.id}>{item.code} · {item.name}</option>)}</select></label><label className="form-field">Ngày bảo trì kế tiếp<input required type="date" value={draft.maintenance??e.maintenanceDue} onChange={event=>setDraft({...draft,maintenance:event.target.value})}/></label>
          <label className="form-field">Kỹ thuật viên phụ trách<input required maxLength={100} value={draft.technician??e.technician??""} onChange={event=>setDraft({...draft,technician:event.target.value})}/></label>
          <label className="form-field">Thiết bị dự phòng<select value={draft.backupId??e.backupId??""} onChange={event=>setDraft({...draft,backupId:event.target.value})}><option value="">Chưa bố trí</option>{state.equipment.filter(item=>item.id!==e.id&&(item.id===e.backupId||equipmentStatus(item)==="Sẵn sàng")).map(item=><option key={item.id} value={item.id}>{item.code} · {item.name}</option>)}</select></label>
          <button className="btn-primary" disabled={pending}>Xác nhận lịch bảo trì</button>
        </form>}
        <div><h3>Điều chuyển thiết bị</h3>
          {equipmentStatus(e)==="Sẵn sàng"&&target?<><p>{e.name} đang sẵn sàng. Kiểm tra khả năng sử dụng tại khoa tiếp nhận trước khi xác nhận.</p>
            <label className="form-field">Khoa tiếp nhận<select value={target.dep.id} onChange={event=>setDraft({...draft,destination:event.target.value})}>{transferTargets.map(row=><option key={row.dep.id} value={row.dep.id}>{row.dep.name} · dự kiến tăng {row.increase} lượt</option>)}</select></label>
            {can("equipment-transfer")&&<button className="btn-primary" disabled={pending} onClick={()=>void send({type:"equipment-transfer",id:e.id,from:e.departmentId,to:target.dep.id})}>Xác nhận điều chuyển</button>}
          </>:<p>Chọn thiết bị sẵn sàng và kiểm tra dự báo tăng lượt đến ở khoa khác.</p>}
        </div>
        <div><h3>Danh sách ưu tiên kiểm tra</h3>{state.equipment.filter(item=>["Đang sửa chữa","Sắp đến hạn bảo trì"].includes(equipmentStatus(item))||item.utilization>=90).sort((a,b)=>a.maintenanceDue.localeCompare(b.maintenanceDue)).map(item=><p key={item.id}>{item.name} · {item.status} · {item.utilization}% · {item.maintenanceDue<localToday()?"Quá hạn":"Hạn bảo trì"}: {item.maintenanceDue}</p>)}<button className="btn-outline" onClick={()=>exportRows("bao-tri",[["Mã","Thiết bị","Trạng thái","Hiệu suất","Hạn bảo trì"],...state.equipment.map(item=>[item.code,item.name,item.status,item.utilization,item.maintenanceDue])])}>Xuất lịch thiết bị</button></div>
      </>}
      {section==="reports"&&<>
        <div><h3>Kiểm tra độ đầy đủ dữ liệu</h3><p>{state.departments.length} khoa · {state.arrivals.length} bản ghi tiếp nhận · {state.shifts.length} ca trực.</p><p>Trong 14 ngày gần nhất: {new Set(state.arrivals.filter(row=>row.date>=localToday(-13)&&row.date<=localToday()).map(row=>row.date)).size}/14 ngày có dữ liệu.</p><p>Ngày mai: {state.shifts.filter(row=>row.date===localToday(1)).length}/{state.departments.length*3} ca đã phân công.</p><p className="field-hint">Ngày không có bản ghi chưa được xem là không có bệnh nhân. Công suất giường là ảnh chụp hiện tại, không phải lịch sử theo ngày.</p></div>
        <div><h3>Chi tiết tiếp nhận theo ngày / ca</h3><label className="form-field">Ngày báo cáo<input type="date" value={date} onChange={event=>{if(event.target.value)setDate(event.target.value)}}/></label><div className="table-scroll"><table className="data-table"><thead><tr><th>Khoa</th><th>Ca</th><th>Lượt</th></tr></thead><tbody>{state.arrivals.filter(row=>row.date===date).map(row=><tr key={row.id}><td>{state.departments.find(dep=>dep.id===row.departmentId)?.name}</td><td>{row.shift}</td><td>{row.count}</td></tr>)}</tbody></table></div>{!state.arrivals.some(row=>row.date===date)&&<p>Chưa có dữ liệu ngày đã chọn.</p>}<button className="btn-outline" onClick={()=>exportRows("tiep-nhan-chi-tiet",[["Ngày","Khoa","Ca","Lượt"],...state.arrivals.filter(row=>row.date===date).map(row=>[row.date,state.departments.find(dep=>dep.id===row.departmentId)?.name??"",row.shift,row.count])])}>Xuất chi tiết ngày</button></div>
      </>}
      {section==="forecast"&&d&&<>
        {can("department-policy")&&<form onSubmit={event=>{event.preventDefault();void send({type:"department-policy",id:d.id,admissionRate:value("admissionRate",d.admissionRate),avgStayDays:value("avgStayDays",d.avgStayDays)})}}><h3>Hiệu chỉnh giả định mô hình</h3>{departmentSelect}{field("admissionRate","Tỷ lệ nhập viện (%)",d.admissionRate,0,100)}{field("avgStayDays","Ngày nằm trung bình",d.avgStayDays,1,365,.01)}{save}</form>}
        <div><h3>Tham số dự báo theo khoa</h3>{state.departments.map(dep=><p key={dep.id}>{dep.name} · nhập viện {dep.admissionRate}% · nằm viện trung bình {dep.avgStayDays} ngày.</p>)}</div>
      </>}
      </div>
    </Panel>
    </div>
    <div hidden={tab!=="recommendations"} role="tabpanel" id={`panel-${section}-recommendations`} aria-labelledby={`tab-${section}-recommendations`}>
    <Panel title="Khuyến nghị và ghi nhận quyết định" subtitle="Xem căn cứ và ghi nhận kết quả xem xét của người quản lý.">
      {!recommendations.length&&<div className="decision-empty"><CheckCircle2 size={30}/><h3>Chưa có khuyến nghị cần xử lý</h3><p>Các chỉ số hiện tại chưa kích hoạt cảnh báo của phân hệ.</p></div>}
      {recommendations.map(item=><div className="activity-row" key={item.key}><div><strong>{item.title}</strong><p>{item.detail}</p><button className="small-action" disabled={pending} onClick={()=>void log(`${item.title}: ${item.detail}`.slice(0,450))}>Ghi nhận đã xem xét</button></div></div>)}
    </Panel></div>
    <div hidden={tab!=="history"} role="tabpanel" id={`panel-${section}-history`} aria-labelledby={`tab-${section}-history`}>
    <Panel title="Nhật ký quyết định và nghiệp vụ gần đây" subtitle="Các thao tác đã lưu từ backend"><div className="activity-list">{state.activities.map(item=><div className="activity-row" key={item.id}><div><strong>{item.action}</strong><p>{item.detail}</p><small>{item.actor&&`${item.actor} · `}{new Date(item.createdAt).toLocaleString("vi-VN")}</small></div></div>)}</div></Panel>
    </div>
    {message&&<p className="decision-success" role="status"><CheckCircle2 size={17}/>{message}</p>}
  </section>;
}
