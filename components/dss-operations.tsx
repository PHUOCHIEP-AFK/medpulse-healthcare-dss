"use client";
import { useMemo, useState } from "react";
import { Activity, ArrowRight, BedDouble, Box, CalendarDays, Check, ChevronDown, ClipboardList, Download, Filter, Info, PackageCheck, Pencil, Plus, Search, SlidersHorizontal, Stethoscope, Truck, UsersRound, Wrench } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { analytics, equipmentStatus, bedLabels, freeBeds, bedRisk, decisions, defaultSettings, downloadCsv, fmt, forecast, localToday, money, pct, prettyDate, projectedOccupancy, reorderQty, shiftRequirement, supplyDays, supplyRisk, type State, type Supply, type StaffShift, type BedStatus } from "../lib/dss";
import { Empty, Meter, Panel, Status, tooltipStyle } from "./dss-ui";
import { OverviewDialog } from "./dss-dashboard";
import { printReport } from "../lib/report-export";

type Props={state:State;priority?:boolean;openModal:(type:string,item:unknown)=>void;navigate:(page:string)=>void;can?:(action:string)=>boolean;mutate:(payload:Record<string,unknown>)=>Promise<boolean>};

export function BedsPage({state,openModal,mutate,can,priority}:Props) {
  const a=analytics(state);
  const settings=state.settings??defaultSettings;
  const [selectedId,setSelectedId]=useState(()=> (priority?[...state.departments].sort((a,b)=>pct(b.occupied,b.beds)-pct(a.occupied,a.beds))[0]:state.departments[0])?.id);
  const selected=state.departments.find(dept=>dept.id===selectedId)??state.departments[0];
  const candidates=state.departments.filter(dept=>dept.id!==selected?.id&&freeBeds(dept)>0).sort((x,y)=>freeBeds(y)-freeBeds(x));
  const [page,setPage]=useState(0);
  const [bed,setBed]=useState<{slot:number;previous:BedStatus}|null>(null);
  const [pending,setPending]=useState(false);
  const [plan,setPlan]=useState("");
  const lastPage=Math.max(0,Math.ceil((selected?.beds??0)/120)-1);
  const offset=Math.min(page,lastPage)*120;
  const slots=Math.min((selected?.beds??0)-offset,120);
  const options=[
    ...(candidates[0]?[{id:"share",text:`Xem xét phân bổ tối đa ${Math.min(5,freeBeds(candidates[0]))} giường tại ${candidates[0].name} sau khi khoa xác nhận khả năng tiếp nhận.`}]:[]),
    {id:"reserve",text:"Kiểm tra sức chứa được phép, nhân lực và thiết bị trước khi mở giường dự phòng."},
  ];
  return <div className="page-stack">
    <div className="page-banner"><div className="banner-icon teal"><BedDouble size={22}/></div><div><h2>Điều phối giường bệnh</h2><p>Theo dõi tải hiện tại, dự báo ngày mai và cập nhật số giường sử dụng theo từng khoa.</p></div><span className="banner-stat">{fmt(state.departments.reduce((total,department)=>total+freeBeds(department),0))} <small>giường trống</small></span></div>
    <div className="compact-metrics"><div><span>Tổng sức chứa</span><strong>{fmt(a.beds)}</strong><small>giường</small></div><div><span>Đang sử dụng</span><strong>{fmt(a.occupied)}</strong><small>giường</small></div><div><span>Công suất toàn viện</span><strong>{a.occupancy}%</strong><small>hiện tại</small></div><div><span>Khoa cần theo dõi</span><strong>{a.bedAlerts.length}</strong><small>khoa từ ngưỡng {settings.bedWarning}%</small></div></div>
    <div className="section-heading"><div><h3>Công suất theo chuyên khoa</h3><p>Đang sử dụng, còn trống và tải dự kiến theo từng khoa.</p></div><span className="chip"><span className="live-dot"/> Cập nhật theo dữ liệu đã lưu</span></div>
    <div className="bed-grid">{state.departments.map(d=>{
      const rate=pct(d.occupied,d.beds),p=projectedOccupancy(state,d),pr=pct(p,d.beds);
      return <article key={d.id} className="bed-card">
        <div className="bed-card-top"><span className="dept-icon" style={{background:d.color+"18",color:d.color}}>{d.shortName.slice(0,3)}</span><Status risk={bedRisk(rate,settings)}/></div>
        <h3>{d.name}</h3><div className="bed-count"><strong>{d.occupied}</strong><span>/ {d.beds} giường</span><b>{rate}%</b></div><Meter value={rate}/>
        <div className="bed-card-bottom"><div><small>Dự kiến ngày mai</small><b className={pr>=settings.bedCritical?"danger-text":pr>=settings.bedWarning?"warning-text":""}>{p} giường · {pr}%</b></div><div><small>Còn trống</small><b>{freeBeds(d)} giường</b></div></div>
        {can?.("beds")&&!d.bedSlots&&<button className="btn-ghost block" onClick={()=>openModal("beds",d)}><Pencil size={14}/> Cập nhật giường <ArrowRight size={14}/></button>}
      </article>;
    })}</div>
    {selected&&<div className="operations-split">
      <Panel title="Sơ đồ công suất theo khoa" subtitle={`${selected.occupied} đang dùng · ${freeBeds(selected)} còn trống`} action={<label className="filter-select"><select aria-label="Chọn khoa xem giường" value={selected.id} onChange={e=>{setSelectedId(Number(e.target.value));setPage(0);setPlan("");}}>{state.departments.map(dept=><option value={dept.id} key={dept.id}>{dept.name}</option>)}</select></label>}>
        <div className="operation-bed-grid">{Array.from({length:slots},(_,index)=>{
          const slot=offset+index+1;
          const previous=selected.bedSlots?.[slot-1]??(slot<=selected.occupied?"occupied":"free");
          const label=`Giường ${slot} · ${bedLabels[previous]}`;
          return can?.("bed-slot")?<button type="button" className={previous} title={label} aria-label={label} key={slot} onClick={()=>setBed({slot,previous})}><BedDouble size={15}/>{slot}</button>:
            <span className={previous} title={label} aria-label={label} key={slot}><BedDouble size={15}/>{slot}</span>;
        })}</div>
        {!selected.bedSlots&&slots>0&&<p className="field-hint">Sơ đồ khởi tạo từ số giường đang sử dụng đã lưu. Kiểm tra số giường thực tế trước lần cập nhật đầu tiên.</p>}
        {lastPage>0&&<div className="table-actions"><button className="btn-outline" disabled={!offset} onClick={()=>setPage(offset/120-1)}>Trang trước</button><span>{offset/120+1}/{lastPage+1}</span><button className="btn-outline" disabled={offset/120>=lastPage} onClick={()=>setPage(offset/120+1)}>Trang sau</button></div>}
        {bed&&<OverviewDialog title={`${selected.name} · Giường ${bed.slot}`} onClose={()=>setBed(null)}>
          <div className="bed-status-actions">{Object.entries(bedLabels).map(([status,label])=><button className={`btn-outline ${status}`} disabled={pending||status===bed.previous||(status==="locked"&&bed.previous==="occupied")||(bed.previous==="locked"&&status!=="free")} key={status} onClick={async()=>{
            setPending(true);
            try {if(await mutate({type:"bed-slot",id:selected.id,...bed,status}))setBed(null);}
            finally {setPending(false);}
          }}>{label}</button>)}</div>
        </OverviewDialog>}
        {slots===0&&<Empty>Khoa chưa có giường trong danh mục.</Empty>}
        <div className="operation-bed-legend"><span><i/> Còn trống</span><span><i className="occupied"/> Đang sử dụng</span><span><i className="cleaning"/> Đang vệ sinh / Chờ</span><span><i className="locked"/> Khóa sửa chữa</span></div>
      </Panel>
      <Panel title="Phương án giảm tải" subtitle={`Khoa đang xem: ${selected.name}`}>
        {candidates.length?<ul className="operation-summary-list">{candidates.slice(0,4).map(dept=><li key={dept.id}><strong>{dept.name}</strong><span>{freeBeds(dept)} giường trống</span></li>)}</ul>:<Empty>Chưa có khoa khác còn giường trống.</Empty>}
        {pct(selected.occupied,selected.beds)>=settings.bedWarning&&<fieldset className="bed-plans">
          <legend>So sánh phương án</legend>{options.map(option=><label key={option.id}><input type="radio" name="bed-plan" checked={plan===option.id} onChange={()=>setPlan(option.id)}/>{option.text}</label>)}
          {can?.("decision")&&<button className="btn-primary" disabled={!plan||pending} onClick={async()=>{
            setPending(true);
            try {if(await mutate({type:"decision",detail:`Phê duyệt phương án điều phối giường cho ${selected.name}. ${options.find(option=>option.id===plan)?.text}`}))setPlan("");}
            finally {setPending(false);}
          }}>Phê duyệt phương án điều phối</button>}
        </fieldset>}
      </Panel>
    </div>}
    <div className="info-strip spacious"><Info size={19}/><div><b>Ngưỡng cảnh báo được dùng trong bản demo</b><p>Từ {settings.bedWarning}%: cần theo dõi. Từ {settings.bedCritical}%: nguy cơ cao. Công suất dự kiến có thể vượt 100% để báo hiệu thiếu chỗ, không phải bệnh nhân đã được nhận vượt sức chứa.</p></div></div>
  </div>;
}

export function StaffPage({state,openModal,can,priority}:Props) {
  const [date,setDate]=useState(localToday(1)),[shiftFilter,setShiftFilter]=useState("Tất cả");
  const [departmentFilter,setDepartmentFilter]=useState("");
  const [shortagesOnly,setShortagesOnly]=useState(priority??false);
  const [volume,setVolume]=useState(35),[quota,setQuota]=useState(12),[assigned,setAssigned]=useState(2);
  const needed=Math.ceil(volume/Math.max(1,quota));
  const rows:StaffShift[]=state.departments.filter(department=>!departmentFilter||String(department.id)===departmentFilter).flatMap(department=>["Sáng","Chiều","Đêm"].filter(shift=>shiftFilter==="Tất cả"||shift===shiftFilter).map(shift=>state.shifts.find(s=>s.date===date&&s.departmentId===department.id&&s.shift===shift)??{id:0,departmentId:department.id,date,shift,doctors:0,nurses:0}));
  const short=rows.map(s=>shiftRequirement(state,s)).reduce((a,r)=>({doctors:a.doctors+r.doctorGap,nurses:a.nurses+r.nurseGap}),{doctors:0,nurses:0});
  const visibleRows=shortagesOnly?rows.filter(shift=>{const need=shiftRequirement(state,shift);return need.doctorGap+need.nurseGap>0;}):rows;
  return <div className="page-stack">
    <div className="page-banner"><div className="banner-icon blue"><UsersRound size={22}/></div><div><h2>Nhân sự & lịch trực</h2><p>Đối chiếu số nhân sự phân công với nhu cầu theo lượng bệnh nhân dự báo.</p></div><span className="banner-stat">{visibleRows.length} <small>ca/khoa</small></span></div>
    <div className="compact-metrics"><div><span>Bác sĩ theo danh mục</span><strong>{state.departments.reduce((x,d)=>x+d.doctors,0)}</strong><small>người</small></div><div><span>Điều dưỡng theo danh mục</span><strong>{state.departments.reduce((x,d)=>x+d.nurses,0)}</strong><small>người</small></div><div><span>Thiếu bác sĩ dự kiến</span><strong>{short.doctors}</strong><small>vị trí ca được lọc</small></div><div><span>Thiếu điều dưỡng</span><strong>{short.nurses}</strong><small>vị trí ca được lọc</small></div></div>
    <div className="operations-split">
    <Panel title="Phân bổ nhân lực theo ca" subtitle={can?.("shift")?"Số lượng phân công có thể chỉnh sửa trực tiếp":"Theo dõi số lượng đã bố trí theo ngày và ca"} action={<div className="filter-row"><label className="filter-select"><select aria-label="Khoa trực" value={departmentFilter} onChange={e=>setDepartmentFilter(e.target.value)}><option value="">Tất cả khoa</option>{state.departments.map(dept=><option key={dept.id} value={dept.id}>{dept.name}</option>)}</select></label><label className="filter-select"><CalendarDays size={15}/><input aria-label="Ngày trực" type="date" value={date} onChange={e=>{if(e.target.value)setDate(e.target.value)}}/></label><label className="filter-select"><select aria-label="Ca trực" value={shiftFilter} onChange={e=>setShiftFilter(e.target.value)}>{["Tất cả","Sáng","Chiều","Đêm"].map(t=><option key={t}>{t}</option>)}</select><ChevronDown size={14}/></label></div>}>
      <div className="table-scroll"><table className="data-table"><thead><tr><th>Khoa / Phòng</th><th>Ca trực</th><th>Tải ca ước tính</th><th>Bác sĩ</th><th>Điều dưỡng</th><th>Đánh giá</th><th></th></tr></thead><tbody>
      {visibleRows.map(s=>{const r=shiftRequirement(state,s),d=state.departments.find(d=>d.id===s.departmentId);return <tr key={`${s.departmentId}-${s.shift}`}>
        <td><span className="table-primary"><span className="small-color-dot" style={{background:d?.color}}/>{d?.name}</span></td>
        <td><span className="shift-label">{s.shift}</span></td><td>{r.patients}<small className="staff-quota">Định mức {r.doctorQuota} BS · {r.nurseQuota} ĐD</small></td>
        <td><strong>{s.doctors}</strong> <span className="muted">/ cần {r.doctors}</span></td>
        <td><strong>{s.nurses}</strong> <span className="muted">/ cần {r.nurses}</span></td>
        <td><Status risk={r.doctorGap+r.nurseGap?"warning":"stable"} label={r.doctorGap+r.nurseGap?`Thiếu ${r.doctorGap} BS · ${r.nurseGap} ĐD`:s.doctors>r.doctors||s.nurses>r.nurses?`Dư ${s.doctors-r.doctors} BS · ${s.nurses-r.nurses} ĐD`:"Đáp ứng"}/></td>
        <td>{can?.("shift")?<button className="small-action" onClick={()=>openModal("shift",s)}>{s.id ? "Điều chỉnh" : "Phân công"}</button>:<span className="muted">{s.id ? "Đã phân công" : "Chưa phân công"}</span>}</td>
      </tr>})}
      </tbody></table></div>
      {!visibleRows.length&&<Empty>{shortagesOnly?"Không có ca thiếu nhân sự theo bộ lọc.":"Không có ca phù hợp bộ lọc."}</Empty>}
      <button type="button" className="btn-outline" aria-pressed={shortagesOnly} onClick={()=>setShortagesOnly(value=>!value)}>{shortagesOnly?"Hiện tất cả ca":"Chỉ hiện ca thiếu nhân sự"}</button>
      <p className="table-note"><Info size={15}/> Nhu cầu = làm tròn lên (lượt dự kiến trong ca ÷ định mức lượt mỗi người). Ca sáng 07:00–14:00, ca chiều 14:00–21:00, ca đêm 21:00–07:00.</p>
    </Panel>
    <Panel title="Tính nhanh định mức ca trực" subtitle="Ước tính số bác sĩ cần cho một ca">
      <div className="operation-calculator">
        <label className="form-field">Lượt tiếp nhận dự kiến<input type="number" min={0} value={volume} onChange={e=>setVolume(Math.max(0,Math.floor(Number(e.target.value))))}/></label>
        <label className="form-field">Lượt mỗi bác sĩ mỗi ca<input type="number" min={1} value={quota} onChange={e=>setQuota(Math.max(1,Math.floor(Number(e.target.value))))}/></label>
        <label className="form-field">Bác sĩ đã bố trí<input type="number" min={0} value={assigned} onChange={e=>setAssigned(Math.max(0,Math.floor(Number(e.target.value))))}/></label>
        <output className="operation-result">Cần {fmt(needed)} bác sĩ · Thiếu {fmt(Math.max(0,needed-assigned))}</output>
      </div>
    </Panel>
    </div>
  </div>;
}

export function InventoryPage({state,openModal,mutate,can,priority}:Props) {
  const [search,setSearch]=useState(""),[filter,setFilter]=useState(priority?"Nguy cơ":"Tất cả"),[tab,setTab]=useState("stock");
  const [bufferOverride,setBuffer]=useState<number|null>(null);
  const buffer=bufferOverride??state.settings?.safetyDays??4;
  const rows=state.supplies.filter(s=>(s.name.toLowerCase()+s.sku.toLowerCase()).includes(search.toLowerCase())&&(filter==="Tất cả"||(filter==="Nguy cơ"&&supplyRisk(s,state.settings?.safetyDays)!=="stable")||s.category===filter));
  const risks=state.supplies.filter(s=>supplyRisk(s,state.settings?.safetyDays)!=="stable"),value=state.supplies.reduce((x,s)=>x+s.stock*s.unitPrice,0);
  const categories=["Tất cả","Nguy cơ",...new Set(state.supplies.map(s=>s.category))];
  return <div className="page-stack">
    <div className="page-banner"><div className="banner-icon amber"><Box size={22}/></div><div><h2>Kho thuốc & vật tư y tế</h2><p>Kiểm soát tồn kho, dự kiến số ngày đủ dùng và lập đề xuất mua.</p></div><button className="btn-primary" onClick={()=>{setTab("stock");setFilter("Nguy cơ")}}><Filter size={16}/> Xem vật tư cần nhập</button></div>
    <div className="compact-metrics"><div><span>Danh mục vật tư</span><strong>{state.supplies.length}</strong><small>mã hàng</small></div><div><span>Giá trị tồn kho</span><strong>{(value/1000000).toFixed(1)} tr</strong><small>VNĐ · ước tính</small></div><div><span>Rủi ro thiếu hàng</span><strong>{risks.length}</strong><small>mặt hàng</small></div><div><span>Đơn mua chờ xử lý</span><strong>{state.orders.filter(o=>!["Đã nhận","Hủy"].includes(o.status)).length}</strong><small>đề xuất</small></div></div>
    <div className="segment-tabs"><button className={tab==="stock"?"active":""} onClick={()=>setTab("stock")}><Box size={16}/> Danh mục tồn kho</button><button className={tab==="orders"?"active":""} onClick={()=>setTab("orders")}><Truck size={16}/> Đề xuất mua sắm <span>{state.orders.length}</span></button></div>
    {tab==="stock"?<Panel title="Danh sách vật tư" subtitle={`${rows.length} / ${state.supplies.length} mặt hàng`} action={<div className="filter-row"><label className="search-field"><Search size={15}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Tìm tên hoặc mã vật tư" aria-label="Tìm vật tư"/></label><label className="filter-select"><select aria-label="Lọc loại vật tư" value={filter} onChange={e=>setFilter(e.target.value)}>{categories.map(x=><option key={x}>{x}</option>)}</select><ChevronDown size={14}/></label></div>}>
      <label className="operation-range">Dự phòng khi tính đề xuất mua <input type="range" min={0} max={Math.max(14,state.settings?.safetyDays??4)} value={buffer} onChange={event=>setBuffer(Number(event.target.value))}/><output>+{buffer} ngày</output></label>
      <div className="table-scroll"><table className="data-table"><thead><tr><th>Mã / Tên vật tư</th><th>Tồn kho</th><th>Dùng/ngày</th><th>Đủ dùng</th><th>Cung ứng</th><th>Cảnh báo</th><th>Đề xuất mua</th><th>Thao tác</th></tr></thead><tbody>
        {rows.map(s=><tr key={s.id}><td><div className="item-name"><div className="item-symbol"><PackageCheck size={17}/></div><div><strong>{s.name}</strong><small>{s.sku} · {s.category}</small></div></div></td><td><strong>{fmt(s.stock)}</strong> <span className="muted">{s.unit}</span></td><td>{s.dailyUse.toLocaleString("vi-VN")}</td><td>{s.dailyUse>0?`${supplyDays(s).toFixed(2)} ngày`:"—"}</td><td>{s.leadDays} ngày</td><td><Status risk={supplyRisk(s,state.settings?.safetyDays)} label={supplyRisk(s,state.settings?.safetyDays)==="critical"?"Cần nhập gấp":supplyRisk(s,state.settings?.safetyDays)==="warning"?"Theo dõi":"Đủ hàng"}/></td><td><strong>{fmt(reorderQty(s,buffer))}</strong> {s.unit}</td><td>{can?.("stock")&&<div className="table-actions"><button title="Nhập / xuất kho" className="icon-button" onClick={()=>openModal("stock",s)}><SlidersHorizontal size={16}/></button><button title="Tạo đề xuất mua" className="icon-button accent" onClick={()=>openModal("order",{...s,suggestedQuantity:reorderQty(s,buffer)})}><Plus size={17}/></button></div>}</td></tr>)}
      </tbody></table>{!rows.length&&<Empty>Không tìm thấy vật tư phù hợp.</Empty>}</div>
    </Panel>:<Panel title="Danh sách đề xuất mua sắm" subtitle="Đơn mua được lưu và cập nhật trạng thái">
      <div className="table-scroll"><table className="data-table"><thead><tr><th>Mã đơn</th><th>Vật tư</th><th>Số lượng</th><th>Giá trị ước tính</th><th>Ngày tạo</th><th>Trạng thái</th><th>Thao tác</th></tr></thead><tbody>
        {state.orders.map(o=>{const s=state.supplies.find(s=>s.id===o.supplyId);return <tr key={o.id}><td><strong>PO-{String(o.id).padStart(4,"0")}</strong></td><td>{s?.name}</td><td>{fmt(o.quantity)} {s?.unit}</td><td>{money(o.estimatedCost)}</td><td>{new Date(o.createdAt).toLocaleDateString("vi-VN",{timeZone:"Asia/Ho_Chi_Minh"})}</td><td><span className={`order-status ${o.status==="Đã nhận"?"complete":o.status==="Hủy"?"cancel":""}`}>{o.status}</span></td><td>{!["Đã nhận","Hủy"].includes(o.status)?<div className="table-actions">{o.status==="Chờ duyệt"&&can?.("approve")&&<button className="small-action" onClick={()=>mutate({type:"approve",id:o.id,status:"Đang xử lý"})}>Phê duyệt đề xuất mua sắm</button>}{o.status==="Đang xử lý"&&can?.("receive")&&<button className="small-action" onClick={()=>mutate({type:"receive",id:o.id})}>Xác nhận nhận hàng</button>}{can?.("approve")&&<button title="Hủy đơn" className="icon-button" onClick={()=>mutate({type:"approve",id:o.id,status:"Hủy"})}>×</button>}</div>:<span className="muted">Hoàn tất</span>}</td></tr>})}
      </tbody></table></div>
    </Panel>}
    <div className="info-strip spacious"><Info size={19}/><div><b>Cách tính lượng mua tham khảo</b><p>Lượng mua tối thiểu = (ngày cung ứng + ngày dự trữ) × mức dùng bình quân mỗi ngày − tồn hiện tại. Kết quả làm tròn lên với mức thấp nhất là 0.</p></div></div>
  </div>;
}

export function EquipmentPage({state,openModal,can,priority}:Props) {
  const [department,setDepartment]=useState("");
  const [priorityOnly,setPriorityOnly]=useState(priority??false);
  const [status,setStatus]=useState("");
  const advice=(item:State["equipment"][number])=>equipmentStatus(item)==="Đang sửa chữa"?"Kiểm tra tình trạng vận hành":item.maintenanceDue<=localToday(7)?"Rà soát lịch bảo trì":item.utilization>=90?"Rà soát mức tải":"Theo dõi định kỳ";
  const equipmentRows=state.equipment.filter(item=>(!department||String(item.departmentId)===department)&&(!status||equipmentStatus(item)===status)&&(!priorityOnly||advice(item)!=="Theo dõi định kỳ"));
  const active=state.equipment.filter(e=>e.status==="Đang hoạt động").length;
  const avg=state.equipment.length?Math.round(state.equipment.reduce((x,e)=>x+e.utilization,0)/state.equipment.length):0;
  return <div className="page-stack">
    <div className="page-banner"><div className="banner-icon violet"><Activity size={22}/></div><div><h2>Hiệu suất thiết bị y tế</h2><p>Giám sát mức sử dụng, lịch bảo trì và tình trạng sẵn sàng của thiết bị.</p></div><span className="banner-stat">{active}/{state.equipment.length} <small>đang hoạt động</small></span></div>
    <div className="compact-metrics"><div><span>Tổng thiết bị</span><strong>{state.equipment.length}</strong><small>máy theo dõi</small></div><div><span>Sẵn sàng sử dụng</span><strong>{active}</strong><small>máy</small></div><div><span>Hiệu suất trung bình</span><strong>{avg}%</strong><small>mức sử dụng mẫu</small></div><div><span>Thiết bị sử dụng cao</span><strong>{state.equipment.filter(e=>e.utilization>=90).length}</strong><small>từ 90%</small></div></div>
    <Panel title="Thiết bị và lịch bảo trì" subtitle={`${equipmentRows.length} thiết bị trong bộ lọc`} action={<div className="filter-row"><label className="filter-select"><select aria-label="Khoa quản lý thiết bị" value={department} onChange={event=>setDepartment(event.target.value)}><option value="">Tất cả khoa</option>{state.departments.map(dept=><option key={dept.id} value={dept.id}>{dept.name}</option>)}</select></label><label className="filter-select"><select aria-label="Trạng thái thiết bị" value={status} onChange={event=>setStatus(event.target.value)}><option value="">Tất cả trạng thái</option>{["Đang hoạt động","Sẵn sàng","Sắp đến hạn bảo trì","Đang sửa chữa"].map(value=><option key={value}>{value}</option>)}</select></label><button className="btn-outline" aria-pressed={priorityOnly} onClick={()=>setPriorityOnly(value=>!value)}>{priorityOnly?"Hiện tất cả mức":"Chỉ hiện cần chú ý"}</button></div>}><div className="table-scroll"><table className="data-table"><thead><tr><th>Thiết bị</th><th>Khoa sử dụng</th><th>Mức sử dụng</th><th>Bảo trì gần nhất</th><th>Bảo trì kế tiếp</th><th>Trạng thái</th><th>Gợi ý DSS</th>{can?.("equipment")&&<th>Thao tác</th>}</tr></thead><tbody>
      {equipmentRows.map(e=>{const d=state.departments.find(d=>d.id===e.departmentId);return <tr key={e.id}><td><div className="item-name"><div className="item-symbol violet"><Wrench size={17}/></div><div><strong>{e.name}</strong><small>{e.code}</small></div></div></td><td>{d?.name}</td><td><div className="equipment-meter"><Meter value={e.utilization} thin/><strong>{e.utilization}%</strong></div></td><td>{e.lastMaintenance?prettyDate(e.lastMaintenance):"Chưa ghi nhận"}</td><td>{prettyDate(e.maintenanceDue)}{e.technician&&<small className="staff-quota">{e.technician}</small>}</td><td><Status risk={equipmentStatus(e)==="Đang sửa chữa"?"critical":advice(e)!=="Theo dõi định kỳ"?"warning":"stable"} label={equipmentStatus(e)}/></td><td>{advice(e)}</td>{can?.("equipment")&&<td><button className="icon-button" title="Cập nhật thiết bị" onClick={()=>openModal("equipment",e)}><Pencil size={16}/></button></td>}</tr>})}
    </tbody></table>{!equipmentRows.length&&<Empty>Không có thiết bị phù hợp bộ lọc.</Empty>}</div></Panel>
    <div className="info-strip spacious"><Wrench size={19}/><div><b>Khuyến nghị khai thác thiết bị</b><p>Ưu tiên đánh giá việc chia sẻ máy giữa các khoa khi mức sử dụng từ 90% và kiểm tra thiết bị đang bảo trì. Chỉ số sử dụng ở đây là phần trăm được nhập thủ công để mô phỏng, chưa lấy trực tiếp từ máy.</p></div></div>
  </div>;
}

export function ReportsPage({state}:Props) {
  const [range,setRange]=useState("14");
  const [printBlocked,setPrintBlocked]=useState(false);
  const [reportType,setReportType]=useState("overview");
  const [deptFilter,setDeptFilter]=useState("");
  const [shiftFilter,setShiftFilter]=useState("");
  const [supplyFilter,setSupplyFilter]=useState(String(state.supplies[0]?.id??""));
  const reportDepartments=state.departments.filter(d=>!deptFilter||String(d.id)===deptFilter);
  const departmentIds=new Set(reportDepartments.map(d=>d.id));
  const arrivals=state.arrivals.filter(row=>departmentIds.has(row.departmentId)&&(!shiftFilter||row.shift===shiftFilter));
  const supply=state.supplies.find(item=>String(item.id)===supplyFilter);
  const days=Number(range);
  const dates=Array.from({length:days},(_,i)=>localToday(-i));
  const previousStart=localToday(1-2*days);
  const dailyTotals=new Map<string,number>();
  let previousTotal=0;
  let previousRecorded=false;
  for (const row of arrivals) {
    if (dates.includes(row.date)) dailyTotals.set(row.date,(dailyTotals.get(row.date)??0)+row.count);
    else if (row.date>=previousStart&&row.date<dates[days-1]) {
      previousTotal+=row.count;
      previousRecorded=true;
    }
  }
  const reportShifts=state.shifts.filter(row=>dates.includes(row.date)&&departmentIds.has(row.departmentId)&&(!shiftFilter||row.shift===shiftFilter));
  const rows=reportDepartments.map(d=>{
    const list=arrivals.filter(a=>a.departmentId===d.id&&dates.includes(a.date));
    return {id:d.id,name:d.name,color:d.color,count:list.reduce((x,a)=>x+a.count,0),morning:list.filter(a=>a.shift==="Sáng").reduce((x,a)=>x+a.count,0),afternoon:list.filter(a=>a.shift==="Chiều").reduce((x,a)=>x+a.count,0),night:list.filter(a=>a.shift==="Đêm").reduce((x,a)=>x+a.count,0),rate:pct(d.occupied,d.beds),utilization:d.occupied};
  });
  const total=rows.reduce((x,r)=>x+r.count,0);
  const reportTitle=`Báo cáo MedPulse · ${dates.at(-1)} – ${dates[0]}`;
  const reportRows = [
    [reportTitle], ["Tiếp nhận và công suất giường hiện tại"],
    ["Chuyên khoa","Tổng lượt","Ca sáng","Ca chiều","Ca đêm","Công suất giường (%)"],
    ...rows.map(r=>[r.name,r.count,r.morning,r.afternoon,r.night,r.rate]), ["Tổng lượt",total], [],
    ["Lượt theo ngày"], ["Ngày","Lượt tiếp nhận"],
    ...dates.slice().reverse().map(date=>[date,dailyTotals.get(date)??"Chưa ghi nhận"]),
    ["Kỳ liền trước",previousRecorded?previousTotal:"Chưa ghi nhận"], [],
    ["Nhân lực đã bố trí theo ca"], ["Khoa","Ngày","Ca","Bác sĩ","Điều dưỡng"],
    ...reportShifts.map(row=>[state.departments.find(dep=>dep.id===row.departmentId)?.name??"",row.date,row.shift,row.doctors,row.nurses]), [],
    ["Tồn kho hiện tại"], ["Vật tư","Tồn","Đơn vị","Dùng/ngày","Thời gian cung ứng (ngày)"],
    ...state.supplies.map(row=>[row.name,row.stock,row.unit,row.dailyUse,row.leadDays]), [],
    ["Thiết bị hiện tại"], ["Thiết bị","Khoa","Tình trạng","Sử dụng (%)","Hạn bảo trì"],
    ...state.equipment.map(row=>[row.name,state.departments.find(dep=>dep.id===row.departmentId)?.name??"",row.status,row.utilization,row.maintenanceDue]),
  ];
  const stockHistory=(state.stockHistory??[]).filter(row=>dates.includes(row.date));
  const exportsByType:Record<string,(string|number)[][]>={
    overview:reportRows,
    beds:[["Khoa","Đang sử dụng","Tổng giường","Công suất (%)"],...reportDepartments.map(d=>[d.name,d.occupied,d.beds,pct(d.occupied,d.beds)])],
    staff:[["Khoa","Ngày","Ca","Bác sĩ bố trí","Điều dưỡng bố trí","Bác sĩ cần","Điều dưỡng cần"],...reportShifts.map(row=>{
      const need=shiftRequirement(state,row);
      return [reportDepartments.find(dep=>dep.id===row.departmentId)?.name??"",row.date,row.shift,row.doctors,row.nurses,need.doctors,need.nurses];
    })],
    inventory:[["Ngày","Vật tư","Nhập","Xuất","Tồn sau giao dịch"],...stockHistory.map(row=>[
      row.date,state.supplies.find(item=>item.id===row.supplyId)?.name??"",Math.max(0,row.delta),Math.max(0,-row.delta),row.balance
    ])],
  };
  const selectedRows=exportsByType[reportType];
  const trendRows=dates.slice().reverse().map(date=>{
    const beds=(state.bedHistory??[]).filter(row=>row.date===date&&departmentIds.has(row.departmentId));
    const consumption=stockHistory.filter(row=>row.date===date&&row.supplyId===supply?.id);
    return {date:prettyDate(date),count:dailyTotals.get(date)??null,
      beds:beds.length&&beds.length===reportDepartments.length?pct(beds.reduce((n,d)=>n+d.occupied,0),beds.reduce((n,d)=>n+d.beds,0)):null,
      used:consumption.length?consumption.reduce((sum,row)=>sum+Math.max(0,-row.delta),0):null};
  });
  const chartRows=rows.map(r=>({name:r.name.replace(" tổng quát",""),Sáng:r.morning,Chiều:r.afternoon,Đêm:r.night}));
  return <div className="page-stack">
    <div className="page-banner"><div className="banner-icon teal"><ClipboardList size={22}/></div><div><h2>Báo cáo & phân tích DSS</h2><p>Tiếp nhận, công suất giường, ca trực, tồn kho và thiết bị.</p></div><div className="table-actions"><label className="filter-select"><select aria-label="Loại báo cáo" value={reportType} onChange={e=>setReportType(e.target.value)}><option value="overview">Tổng hợp</option><option value="beds">Công suất giường</option><option value="staff">Nhân sự ca trực</option><option value="inventory">Xuất nhập tồn vật tư</option></select></label><button className="btn-primary" onClick={()=>downloadCsv(`medpulse-${reportType}-${localToday()}.csv`,selectedRows)}><Download size={16}/> CSV</button><button className="btn-outline" onClick={()=>setPrintBlocked(!printReport(reportTitle,selectedRows))}>Xem bản in / PDF</button></div></div>
    {printBlocked&&<p role="alert">Cho phép mở cửa sổ bật lên để xem bản in.</p>}
    <div className="report-toolbar"><div><strong>Khoảng phân tích</strong><span>Dựa trên lịch sử tiếp nhận đã lưu</span></div><label className="filter-select"><CalendarDays size={16}/><select value={range} onChange={e=>setRange(e.target.value)} aria-label="Khoảng thời gian"><option value="7">7 ngày gần nhất</option><option value="14">14 ngày gần nhất</option><option value="30">30 ngày gần nhất</option></select><ChevronDown size={14}/></label></div>
    <div className="compact-metrics"><div><span>Tổng lượt tiếp nhận</span><strong>{fmt(total)}</strong><small>{dailyTotals.size}/{days} ngày có số liệu</small></div><div><span>Kỳ {days} ngày liền trước</span><strong>{previousRecorded?fmt(previousTotal):"—"}</strong><small>{previousRecorded?"lượt đã ghi nhận":"Chưa có số liệu"}</small></div><div><span>Ca có phân công</span><strong>{reportShifts.length}</strong><small>trong kỳ đã chọn</small></div><div><span>Công suất toàn viện</span><strong>{analytics(state).occupancy}%</strong><small>ở thời điểm hiện tại</small></div></div>
    <Panel title="Xu hướng vận hành theo ngày" subtitle={`${days} ngày gần nhất · Ngày thiếu bản ghi được để trống`} action={<div className="filter-row">
      <label className="filter-select"><select aria-label="Khoa báo cáo" value={deptFilter} onChange={e=>setDeptFilter(e.target.value)}><option value="">Tất cả khoa</option>{state.departments.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
      <label className="filter-select"><select aria-label="Ca tiếp nhận" value={shiftFilter} onChange={e=>setShiftFilter(e.target.value)}><option value="">Tất cả ca</option>{["Sáng","Chiều","Đêm"].map(value=><option key={value}>{value}</option>)}</select></label>
      <label className="filter-select"><select aria-label="Vật tư theo dõi toàn kho" value={supplyFilter} onChange={e=>setSupplyFilter(e.target.value)}>{state.supplies.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
    </div>}>
      {trendRows.some(row=>row.count!==null||row.beds!==null||row.used!==null)?<div className="chart-wrap report"><ResponsiveContainer width="100%" height="100%"><LineChart data={trendRows} margin={{top:15,right:16,left:-18,bottom:8}}>
        <CartesianGrid vertical={false} stroke="#edf2f4" strokeDasharray="3 5"/><XAxis dataKey="date" tick={{fontSize:11}}/><YAxis yAxisId="count" allowDecimals={false} tick={{fontSize:11}}/><YAxis yAxisId="beds" orientation="right" tickFormatter={n=>`${n}%`}/><YAxis yAxisId="stock" hide/><Tooltip contentStyle={tooltipStyle}/><Line yAxisId="count" dataKey="count" name="Lượt tiếp nhận" stroke="#118e89" strokeWidth={2.5}/><Line yAxisId="beds" dataKey="beds" name="Công suất giường (%)" stroke="#0284c7" strokeWidth={2}/><Line yAxisId="stock" dataKey="used" name={`Xuất kho toàn viện (${supply?.unit??""})`} stroke="#b45309" strokeWidth={2}/>
      </LineChart></ResponsiveContainer></div>:<Empty>Chưa có lượt tiếp nhận được ghi nhận trong kỳ.</Empty>}
    </Panel>
    <Panel title="Đối chiếu báo cáo và khuyến nghị DSS">
      <div className="table-scroll"><table className="data-table"><thead><tr><th>Phạm vi</th><th>Số liệu đã ghi nhận</th><th>Cảnh báo hoặc dự kiến</th></tr></thead><tbody>
        {reportDepartments.map(d=><tr key={d.id}><td>{d.name}</td><td>{d.occupied}/{d.beds} giường hiện tại</td><td>{projectedOccupancy(state,d)} giường dự kiến ngày mai · <Status risk={bedRisk(pct(projectedOccupancy(state,d),d.beds),state.settings)}/></td></tr>)}
        {decisions(state).filter(item=>item.section!=="beds").map(item=><tr key={item.key}><td>{item.title}</td><td>Chỉ số vận hành hiện tại</td><td>{item.detail}</td></tr>)}
      </tbody></table></div>
    </Panel>
    <Panel title="Phân bố bệnh nhân theo khoa và ca" subtitle="Lượt tiếp nhận tổng hợp trong khoảng đã chọn">
      <div className="chart-wrap report"><ResponsiveContainer width="100%" height="100%"><BarChart data={chartRows} margin={{top:10,right:18,left:-18,bottom:0}} barSize={32}>
        <CartesianGrid stroke="#edf2f4" vertical={false} strokeDasharray="3 5"/><XAxis dataKey="name" axisLine={false} tickLine={false} tick={{fontSize:11,fill:"#6b8292"}}/><YAxis axisLine={false} tickLine={false} tick={{fontSize:11,fill:"#91a1ae"}}/><Tooltip contentStyle={tooltipStyle}/><Bar dataKey="Sáng" stackId="a" fill="#118e89"/><Bar dataKey="Chiều" stackId="a" fill="#68beb8"/><Bar dataKey="Đêm" stackId="a" fill="#bfdfdc" radius={[5,5,0,0]}/>
      </BarChart></ResponsiveContainer></div><div className="chart-footer"><span><i className="legend-dot teal"/> Ca sáng <i className="legend-dot mint"/> Ca chiều <i className="legend-dot pale"/> Ca đêm</span><span>Đơn vị: lượt bệnh nhân</span></div>
    </Panel>
    <Panel title="Bảng số liệu chi tiết" subtitle="Lượt theo ca và công suất giường hiện tại">
      <div className="table-scroll"><table className="data-table"><thead><tr><th>Chuyên khoa</th><th>Ca sáng</th><th>Ca chiều</th><th>Ca đêm</th><th>Tổng lượt</th><th>Công suất giường</th></tr></thead><tbody>
        {rows.map(r=><tr key={r.id}><td><span className="table-primary"><span className="small-color-dot" style={{background:r.color}}/>{r.name}</span></td><td>{fmt(r.morning)}</td><td>{fmt(r.afternoon)}</td><td>{fmt(r.night)}</td><td><strong>{fmt(r.count)}</strong></td><td><div className="mini-rate"><Meter value={r.rate} thin/><b>{r.rate}%</b></div></td></tr>)}
      </tbody></table></div>
    </Panel>
  </div>;
}
