"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Activity, ArrowRight, BedDouble, Boxes, ClipboardList, HeartPulse, Lightbulb, Settings2, ShieldAlert, SlidersHorizontal, Sparkles, TrendingUp, UsersRound, X } from "lucide-react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, LabelList, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { analytics, arrivalsByDay, bedLabels, bedRisk, equipmentStatus, decisions, defaultSettings, departmentSeries, fmt, forecast, freeBeds, localToday, prettyDate, supplyDays, money, reorderQty, pct, projectedOccupancy, shiftRequirement, staffPlan, type State, type Decision, type BedStatus } from "../lib/dss";
import { Meter, Metric, Panel, Status, tooltipStyle } from "./dss-ui";
import { overviewSummary, shiftPeriod, type Period } from "../lib/overview";
import { downloadCsv } from "../lib/dss";
import { SettingsForm } from "./medpulse-administration";

type Props={state:State;navigate:(page:string,priority?:boolean)=>void;pages:string[];approve?:(detail:string)=>Promise<boolean>};

export function OverviewDialog({title,children,onClose,wide=false}:{title:string;children:ReactNode;onClose:()=>void;wide?:boolean}) {
  const dialog=useRef<HTMLDialogElement>(null);
  useEffect(()=>{dialog.current?.showModal();},[]);
  return <dialog ref={dialog} className={`overview-dialog ${wide?"overview-dialog-wide":""}`} aria-labelledby="overview-dialog-title" onClose={onClose}>
    <header><h2 id="overview-dialog-title">{title}</h2><button className="icon-button" aria-label="Đóng" onClick={()=>dialog.current?.close()}><X size={20}/></button></header>
    <div className="overview-dialog-content">{children}</div>
  </dialog>;
}
export function DecisionList({state,navigate,pages,limit=6,severity="all",section}:{state:State;navigate:(page:string)=>void;pages:string[];limit?:number;severity?:"all"|"critical"|"warning";section?:string}) {
  const items=decisions(state).filter(item=>(!section||item.section===section)&&(severity==="all"||item.level===severity)).slice(0,limit);
  return <div className="decisions">
    {items.map((item:Decision)=><div className="decision-row" key={item.key}>
      <div className={`decision-signal ${item.level}`}><ShieldAlert size={17}/></div>
      <div className="decision-body"><div className="decision-title">{item.title}</div><p>{item.detail}</p>{pages.includes(item.section)&&<button className="text-btn" onClick={()=>navigate(item.section)}>Xử lý ngay <ArrowRight size={13}/></button>}</div>
    </div>)}
    {!items.length&&<div className="empty">Chưa có cảnh báo ở mức đã chọn.</div>}
  </div>;
}

type MetricSection="beds"|"staff"|"inventory"|"equipment";

type MetricActions={can:(action:string)=>boolean;openModal:(type:string,item:unknown)=>void;mutate:(payload:Record<string,unknown>)=>Promise<boolean>};

export function Dashboard({state,navigate,pages,approve,canEnterArrival,onReception,canConfigure,mutate,can,openModal}:Props&MetricActions&{canEnterArrival:boolean;onReception:(date:string)=>void;canConfigure:boolean}) {
  const settings=state.settings??defaultSettings;
  const [period,setPeriod]=useState<Period>("day"),[anchor,setAnchor]=useState(localToday());
  const [chart,setChart]=useState<"arrivals"|"beds">("arrivals");
  const [severity,setSeverity]=useState<"all"|"critical"|"warning">("all");
  const [dialog,setDialog]=useState<"forecast"|"settings"|null>(null);
  const [metricSection,setMetricSection]=useState<MetricSection|null>(null);
  const summary=overviewSummary(state,period,anchor);
  const periodName={day:"ngày",week:"tuần",month:"tháng",year:"năm"}[period];
  const a=analytics(state), series=summary.series, d=decisions(state);
  const tomorrow=state.departments.reduce((x,dep)=>x+forecast(state,dep.id),0);
  const hasHistory=state.departments.some(dep=>departmentSeries(state,dep.id).length>0);
  const forecastChange=hasHistory&&a.arrivalsToday>0?(tomorrow/a.arrivalsToday-1)*100:null;
  const deptRows=state.departments.map(dep=>({...dep,rate:pct(dep.occupied,dep.beds),projected:projectedOccupancy(state,dep)})).sort((a,b)=>b.rate-a.rate);
  const byShift=summary.byShift;
  const highest=deptRows[0];
  const prioritySupply=[...a.supplyAlerts].sort((x,y)=>supplyDays(x)-supplyDays(y))[0];
  const staffingAlert=d.find(item=>item.section==="staff");
  const deviceAlerts=d.filter(item=>item.section==="equipment");
  const resources=[
    {page:"beds",name:"Giường bệnh",value:`${a.occupied}/${a.beds} giường (${a.occupancy}%)`,rule:`Theo dõi từ ${settings.bedWarning}%, mức cao từ ${settings.bedCritical}%`,status:`${a.bedAlerts.length} khoa cần theo dõi`},
    {page:"staff",name:"Nhân sự ca trực",value:`${fmt(a.staffGap)} vị trí thiếu dự kiến ngày mai`,rule:"Nhu cầu theo lượt dự kiến và định mức từng ca",status:a.staffGap?"Cần rà soát phân công":"Đáp ứng theo dự báo"},
    {page:"inventory",name:"Thuốc và vật tư",value:`${a.supplyAlerts.length}/${state.supplies.length} mặt hàng có cảnh báo`,rule:"So số ngày đủ dùng với thời gian cung ứng và tồn tối thiểu",status:a.supplyAlerts.length?"Xem xét bổ sung":"Chưa có cảnh báo"},
    {page:"equipment",name:"Thiết bị y tế",value:`${deviceAlerts.length}/${state.equipment.length} thiết bị có cảnh báo`,rule:"Trạng thái, mức sử dụng và hạn bảo trì trong 7 ngày",status:deviceAlerts.length?"Cần kiểm tra":"Chưa có cảnh báo"},
  ];
  return <div className="page-stack overview-dashboard">
    <section className="overview-filter" aria-label="Lọc số liệu tổng quan">
      <div><span className="workbench-eyebrow">THỜI GIAN THỐNG KÊ</span><h3>Tổng hợp tiếp nhận theo {periodName}</h3><p>{summary.start} → {summary.end}{period==="week"?" · Thứ Hai đến Chủ Nhật":""}</p></div>
      <div className="overview-filter-controls"><div className="overview-toggle" role="group" aria-label="Chọn chu kỳ thống kê">{(["day","week","month","year"] as Period[]).map(value=><button key={value} aria-pressed={period===value} onClick={()=>setPeriod(value)}>{{day:"Ngày",week:"Tuần",month:"Tháng",year:"Năm"}[value]}</button>)}</div>
        <div className="filter-row"><div className="overview-date-stepper"><button aria-label="Kỳ trước" onClick={()=>setAnchor(shiftPeriod(period,anchor,-1))}>←</button>
          <input aria-label="Mốc thống kê" type={period==="year"?"number":period==="month"?"month":"date"} min={period==="year"?1900:period==="month"?"1900-01":"1900-01-01"} max={period==="year"?9998:period==="month"?"9998-12":"9998-12-31"} value={period==="year"?anchor.slice(0,4):period==="month"?anchor.slice(0,7):anchor} onChange={event=>{const value=event.target.value;if(period==="year"){if(Number(value)>=1900&&Number(value)<=9998)setAnchor(`${value}-01-01`)}else if(value)setAnchor(period==="month"?`${value}-01`:value)}}/>
          <button aria-label="Kỳ sau" onClick={()=>setAnchor(shiftPeriod(period,anchor,1))}>→</button></div><button className="btn-outline" onClick={()=>setAnchor(localToday())}>Hiện tại</button>
          <button className="btn-primary" onClick={()=>downloadCsv(`tiep-nhan-${summary.start}-${summary.end}.csv`,[["Từ ngày",summary.start,"Đến ngày",summary.end],["Khoa","Lượt thực tế","Bản ghi"],...summary.departments.map(row=>[row.name,row.count,row.records]),["Tổng",summary.total,summary.rows.length]])}>Xuất kỳ đã chọn</button>
        </div>
      </div>
    </section>
    <div className="overview-scope"><ClipboardList size={16}/><span><strong>Phạm vi bộ lọc.</strong> Kỳ đã chọn áp dụng cho số lượt tiếp nhận. Giường, vật tư, thiết bị và cảnh báo phản ánh tình trạng hiện tại.</span></div>
    <div className="hero overview-hero">
      <div className="hero-copy">
        <div className="overview-command-label"><span/>Hospital Command Center / Nhóm 4 – MedPulse DSS</div>
        <h1>Điều phối thông minh,<br/><em>quyết định chủ động.</em></h1>
        <p>Giám sát hoạt động toàn viện, phát hiện sớm điểm nghẽn và xem phương án điều phối dựa trên số liệu. <strong>Quyết định cuối cùng thuộc về người quản lý.</strong></p>
        <div className="overview-hero-actions">
          {pages.includes("forecast")&&<><button className="hero-link overview-primary-link" onClick={()=>navigate("forecast")}>Khám phá đề xuất DSS <ArrowRight size={16}/></button><button className="hero-link" onClick={()=>setDialog("forecast")}><SlidersHorizontal size={15}/> Mô phỏng kịch bản What-if</button></>}
          {canEnterArrival&&<button className="hero-link" onClick={()=>onReception(anchor)}>Nhập lượt tiếp nhận <ArrowRight size={16}/></button>}
        </div>
      </div>
      <div className="hero-forecast">
        <div className="overview-forecast-title"><span>DỰ BÁO LƯỢT ĐẾN NGÀY MAI</span><Activity size={18}/></div><div className="overview-forecast-value"><strong>{hasHistory?fmt(tomorrow):"—"}</strong>{forecastChange!==null&&<span>{forecastChange>0?"+":""}{forecastChange.toLocaleString("vi-VN",{maximumFractionDigits:1})}%</span>}</div><small>{hasHistory?`lượt bệnh nhân toàn viện${forecastChange!==null?` (so với ${fmt(a.arrivalsToday)} hôm nay)`:""}`:"Chưa có lịch sử tiếp nhận trong kỳ dự báo"}</small>
        <div className="hero-forecast-rule"/><div className="hero-mini"><span><span className="pulsing-dot"/> Dự báo dựa trên lịch sử {settings.historyDays} ngày</span><TrendingUp size={16}/></div>
      </div>
    </div>
    <div className="metrics overview-metrics" aria-label="Chỉ số nghiệp vụ toàn viện">
      <Metric title={`Tiếp nhận trong ${periodName}`} value={fmt(summary.total)} detail={`${summary.coveredDays}/${summary.days} ngày có bản ghi thực tế`} icon={HeartPulse} tone="blue" action={canEnterArrival?"Ghi nhận tiếp nhận theo ca":"Xem tiếp nhận theo ca"} onOpen={()=>onReception(anchor)}/>
      <Metric title="Công suất giường" value={a.occupancy+"%"} detail={highest?`${highest.name}: ${highest.occupied}/${highest.beds} · ${highest.beds?(100*highest.occupied/highest.beds).toFixed(2):0}%`:"Chưa có khoa"} icon={BedDouble} tone="teal" action="Mở thao tác giường" onOpen={()=>setMetricSection("beds")}/>
      <Metric title="Thiếu nhân sự dự kiến" value={fmt(a.staffGap)} detail={staffingAlert?.detail??(hasHistory?"Vị trí/ca ngày mai":"Chưa đủ lịch sử tiếp nhận")} icon={UsersRound} tone="amber" action="Xử lý ca thiếu nhân sự" onOpen={()=>setMetricSection("staff")}/>
      <Metric title="Vật tư cần theo dõi" value={String(a.supplyAlerts.length).padStart(2,"0")} detail={prioritySupply?`${prioritySupply.name}: ${supplyDays(prioritySupply).toFixed(2)} ngày · cung ứng ${prioritySupply.leadDays} ngày`:"Danh mục có nguy cơ"} icon={Boxes} tone="rose" action="Xử lý vật tư cần theo dõi" onOpen={()=>setMetricSection("inventory")}/>
      <Metric title="Thiết bị cần chú ý" value={fmt(deviceAlerts.length)} detail="Tình trạng, tải sử dụng hoặc hạn bảo trì" icon={Activity} tone="blue" action="Xử lý thiết bị cần kiểm tra" onOpen={()=>setMetricSection("equipment")}/>
    </div>
    <div className="two-col dashboard-grid">
      <Panel title="Biểu đồ vận hành" subtitle={chart==="arrivals"?`${summary.start} → ${summary.end} · ${period==="year"?"Theo tháng":period==="day"?"Theo ca":"Theo ngày"}`:"Công suất hiện tại theo chuyên khoa"} action={<div className="overview-toggle" role="group" aria-label="Chọn biểu đồ">
        <button aria-pressed={chart==="arrivals"} onClick={()=>setChart("arrivals")}>Tiếp nhận</button>
        <button aria-pressed={chart==="beds"} onClick={()=>setChart("beds")}>Công suất giường</button>
      </div>}>
        {chart==="arrivals"&&!summary.rows.length&&<p className="overview-empty" role="status">Chưa có dữ liệu thực tế trong kỳ đã chọn.</p>}
        {chart==="arrivals"?<><div className="chart-wrap">
          <ResponsiveContainer width="100%" height="100%"><AreaChart data={series} margin={{top:8,right:8,left:-24,bottom:0}}>
            <defs><linearGradient id="arrivalsFade" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#29a29c" stopOpacity={.23}/><stop offset="100%" stopColor="#29a29c" stopOpacity={0}/></linearGradient></defs>
            <CartesianGrid stroke="#eaf0f3" strokeDasharray="3 5" vertical={false}/>
            <XAxis dataKey="label" tick={{fontSize:11,fill:"#8b9ba8"}} tickLine={false} axisLine={false} dy={10} interval={1}/>
            <YAxis tick={{fontSize:11,fill:"#8b9ba8"}} tickLine={false} axisLine={false} domain={[0,"auto"]} allowDecimals={false}/>
            <Tooltip contentStyle={tooltipStyle} formatter={(v)=>[`${fmt(Number(v))} lượt`,"Bệnh nhân"]} labelStyle={{color:"#9bc6cc",marginBottom:4}}/>
            <Area type="monotone" dataKey="count" name="Bệnh nhân" stroke="#169991" strokeWidth={3} fill="url(#arrivalsFade)" dot={{r:4,fill:"#169991",stroke:"#fff",strokeWidth:2}} activeDot={{r:5,strokeWidth:2,stroke:"#fff"}}/>
          </AreaChart></ResponsiveContainer>
        </div>
        <div className="chart-footer"><span><i className="legend-dot teal"/> Lượt bệnh nhân</span><span>Khoảng trống: chưa có bản ghi</span></div></>:<>
          <div className="chart-wrap">
            <ResponsiveContainer width="100%" height="100%"><BarChart data={deptRows} margin={{top:12,right:10,left:-18,bottom:4}}>
              <CartesianGrid vertical={false} stroke="#edf2f4" strokeDasharray="3 5"/>
              <XAxis dataKey="shortName" axisLine={false} tickLine={false} tick={{fontSize:11}}/>
              <YAxis domain={[0,100]} tickFormatter={value=>`${value}%`} tick={{fontSize:11}}/>
              <Tooltip contentStyle={tooltipStyle} labelFormatter={(_,payload)=>payload[0]?.payload.name??""} formatter={value=>[`${value}%`,"Công suất hiện tại"]}/>
              <ReferenceLine y={settings.bedWarning} stroke="#d89525" strokeDasharray="4 3"/>
              <Bar dataKey="rate" radius={[5,5,0,0]}>{deptRows.map(dep=><Cell key={dep.id} fill={dep.rate>=settings.bedCritical?"#d35a67":dep.rate>=settings.bedWarning?"#d89525":"#159b94"}/>)}</Bar>
            </BarChart></ResponsiveContainer>
          </div>
          <div className="chart-footer"><span>Ngưỡng theo dõi {settings.bedWarning}%</span><span>Mức cao từ {settings.bedCritical}%</span></div>
        </>}
      </Panel>
      <Panel title="Cảnh báo ưu tiên" subtitle={`${d.filter(item=>severity==="all"||item.level===severity).length} tình huống cần xem xét`} action={<div className="overview-toggle" role="group" aria-label="Lọc mức cảnh báo">
        {(["all","critical","warning"] as const).map(level=><button key={level} aria-pressed={severity===level} onClick={()=>setSeverity(level)}>{{all:"Tất cả",critical:"Mức cao",warning:"Theo dõi"}[level]}</button>)}
      </div>}>
        <DecisionList state={state} navigate={navigate} pages={pages} severity={severity} limit={5}/>
        {pages.includes("forecast")&&<button className="text-btn overview-alert-link" onClick={()=>navigate("forecast")}>Xem đề xuất DSS <ArrowRight size={14}/></button>}
        {canConfigure&&<button className="text-btn overview-alert-link" onClick={()=>setDialog("settings")}><Settings2 size={15}/> Cấu hình ngưỡng</button>}
      </Panel>
    </div>
    <Panel title="Tổng hợp nguồn lực" subtitle="Đối chiếu chỉ số với ngưỡng và định mức nghiệp vụ">
      <div className="table-scroll"><table className="data-table"><thead><tr><th>Nguồn lực</th><th>Chỉ số</th><th>Ngưỡng / Định mức</th><th>Đánh giá</th><th>Chi tiết</th></tr></thead>
        <tbody>{resources.map(row=><tr key={row.page}><td><strong>{row.name}</strong></td><td>{row.value}</td><td>{row.rule}</td><td>{row.status}</td><td>{pages.includes(row.page)&&<button className="text-btn" onClick={()=>navigate(row.page)}>Mở phân hệ <ArrowRight size={13}/></button>}</td></tr>)}</tbody>
      </table></div>
    </Panel>
    <div className="two-col dashboard-grid secondary">
      <Panel title="Tải giường theo chuyên khoa" subtitle={`Công suất hiện tại · ngưỡng cảnh báo ${settings.bedWarning}%`}>
        <div className="dept-mini-list">
          {deptRows.map(dep=><button key={dep.id} className="dept-mini-row" onClick={()=>navigate("beds")}>
            <span className="dept-marker" style={{background:dep.color}}>{dep.shortName.slice(0,2)}</span>
            <span className="dept-info"><b>{dep.name}</b><small>{dep.occupied}/{dep.beds} giường</small></span>
            <span className="dept-mini-meter"><Meter value={dep.rate} thin/></span>
            <strong className={dep.rate>=settings.bedCritical?"danger-text":dep.rate>=settings.bedWarning?"warning-text":""}>{dep.rate}%</strong>
          </button>)}
        </div>
      </Panel>
      <Panel title="Phân bố bệnh nhân theo ca" subtitle={`Tổng lượt trong ${periodName} đã chọn`}>
        <div className="chart-wrap short">
          <ResponsiveContainer width="100%" height="100%"><BarChart data={byShift} margin={{top:12,right:10,left:-25,bottom:3}} barSize={42}>
            <CartesianGrid stroke="#edf2f4" vertical={false} strokeDasharray="3 5"/>
            <XAxis dataKey="shift" axisLine={false} tickLine={false} tick={{fontSize:12,fill:"#667c8d"}}/>
            <YAxis axisLine={false} tickLine={false} tick={{fontSize:11,fill:"#91a1ae"}}/>
            <Tooltip contentStyle={tooltipStyle} formatter={(v)=>[`${fmt(Number(v))} lượt`,"Tiếp nhận"]}/>
            <Bar dataKey="count" radius={[7,7,0,0]}>{byShift.map((_,i)=><Cell key={i} fill={["#139992","#6bbfbd","#bedddd"][i]}/>)}</Bar>
          </BarChart></ResponsiveContainer>
        </div>
        {summary.total>0&&<div className="info-strip"><Lightbulb size={17}/><span>Ca có nhiều lượt nhất trong kỳ: {byShift.filter(row=>row.count===Math.max(...byShift.map(shift=>shift.count))).map(row=>row.shift).join(", ")}.</span></div>}
      </Panel>
    </div>
    <Panel title="Chi tiết tiếp nhận theo khoa" subtitle={`${summary.start} → ${summary.end} · Chỉ cộng số liệu thực tế`}>
      <div className="table-scroll"><table className="data-table"><thead><tr><th>Chuyên khoa</th><th>Tổng lượt</th><th>Tỷ trọng</th><th>Số bản ghi</th></tr></thead><tbody>{summary.departments.map(row=><tr key={row.id}><td>{row.name}</td><td><strong>{fmt(row.count)}</strong></td><td>{pct(row.count,summary.total)}%</td><td>{row.records||"Chưa ghi nhận"}</td></tr>)}</tbody><tfoot><tr><th>Toàn viện</th><th>{fmt(summary.total)}</th><th>{summary.total?"100%":"—"}</th><th>{summary.rows.length}</th></tr></tfoot></table></div>
    </Panel>
    <Panel title="Hoạt động gần đây" subtitle="Nhật ký thao tác gần đây · Không lọc theo kỳ tiếp nhận" action={<span className="chip subtle">Đã lưu trên hệ thống</span>}>
      <div className="activity-list">{state.activities.slice(0,4).map((log,i)=><div className="activity-row" key={log.id}><div className={`activity-glyph ${i%2?"blue":"teal"}`}><ClipboardList size={16}/></div><div><strong>{log.action}</strong><p>{log.detail}</p></div><time>{new Date(log.createdAt).toLocaleString("vi-VN",{timeZone:"Asia/Ho_Chi_Minh",hour:"2-digit",minute:"2-digit",day:"2-digit",month:"2-digit"})}</time></div>)}</div>
    </Panel>
    {metricSection&&<OverviewDialog title={resources.find(resource=>resource.page===metricSection)?.name??"Chi tiết chỉ số"} wide onClose={()=>setMetricSection(null)}>
      <MetricTasks section={metricSection} state={state} can={can} mutate={mutate} openModal={(type,item)=>{setMetricSection(null);openModal(type,item);}}/>
      {pages.includes(metricSection)&&<div className="table-actions"><button className="btn-outline" onClick={()=>{setMetricSection(null);navigate(metricSection,true);}}>Mở phân hệ</button></div>}
    </OverviewDialog>}
    {dialog==="forecast"&&<OverviewDialog title="Mô phỏng kịch bản What-if" onClose={()=>setDialog(null)} wide><ForecastPage state={state} pages={pages} approve={approve} navigate={page=>{setDialog(null);navigate(page);}}/></OverviewDialog>}
    {dialog==="settings"&&<OverviewDialog title="Cấu hình ngưỡng cảnh báo" onClose={()=>setDialog(null)}><SettingsForm state={state} mutate={async payload=>{const saved=await mutate(payload);if(saved)setDialog(null);return saved;}}/></OverviewDialog>}
  </div>;
}

function MetricTasks({section,state,can,mutate,openModal}:MetricActions&{section:MetricSection;state:State}) {
  const [selected,setSelected]=useState("");
  const [slot,setSlot]=useState(1);
  const [pending,setPending]=useState(false);
  const [result,setResult]=useState<boolean|null>(null);
  const alertSupplies=analytics(state).supplyAlerts;
  const alertEquipment=analytics(state).equipmentAlerts;
  const departments=[...state.departments].sort((a,b)=>pct(b.occupied,b.beds)-pct(a.occupied,a.beds));
  const department=departments.find(row=>String(row.id)===selected)??departments[0];
  const current=department?.bedSlots?.[slot-1]??(slot<=(department?.occupied??0)?"occupied":"free");

  async function save(body:Record<string,unknown>) {
    setPending(true);
    setResult(null);
    try {setResult(await mutate(body));}
    finally {setPending(false);}
  }
  const review=(detail:string)=>save({type:"decision",detail});
  const record=(detail:string,label:string)=>can("decision")&&<button className="btn-outline" disabled={pending} onClick={()=>void review(detail)}>{label}</button>;

  return <div className="dialog-body">
    {section==="beds"&&department&&<>
      <label className="form-field">Khoa<select value={department.id} onChange={event=>{setSelected(event.target.value);setSlot(1);setResult(null);}}>{departments.map(row=><option key={row.id} value={row.id}>{row.name}</option>)}</select></label>
      <p>{department.occupied}/{department.beds} giường đang sử dụng · {freeBeds(department)} giường trống.</p>
      {can("bed-slot")&&department.beds>0&&<>
        <label className="form-field">Số giường<input type="number" min={1} max={department.beds} value={slot} onChange={event=>{setSlot(event.currentTarget.valueAsNumber);setResult(null);}}/></label>
        {Number.isInteger(slot)&&slot>=1&&slot<=department.beds&&<>
          <p>Trạng thái hiện tại: <strong>{bedLabels[current]}</strong></p>
          <div className="table-actions">{(Object.keys(bedLabels) as BedStatus[]).filter(status=>status!==current&&(current!=="locked"||status==="free")&&(current!=="occupied"||status!=="locked")).map(status=>
            <button key={status} className="btn-outline" disabled={pending} onClick={()=>void save({type:"bed-slot",id:department.id,slot,previous:current,status})}>{bedLabels[status]}</button>
          )}</div>
        </>}
      </>}
    </>}
    {section==="staff"&&(()=>{
      const shortages=staffPlan(state,localToday(1)).map(shift=>({shift,need:shiftRequirement(state,shift)})).filter(({need})=>need.doctorGap+need.nurseGap>0);
      return shortages.length?shortages.map(({shift,need})=>{
        const name=state.departments.find(row=>row.id===shift.departmentId)?.name??"";
        return <div className="activity-row" key={`${shift.departmentId}-${shift.shift}`}><div><strong>{name} · Ca {shift.shift} · {prettyDate(shift.date)}</strong><p>Thiếu {need.doctorGap} bác sĩ, {need.nurseGap} điều dưỡng.</p></div>
          {can("shift")?<button className="btn-primary" onClick={()=>openModal("shift",shift)}>Phân công</button>:record(`Đề nghị rà soát nhân sự khoa ${name}, ca ${shift.shift}, ngày ${shift.date}: thiếu ${need.doctorGap} bác sĩ và ${need.nurseGap} điều dưỡng.`,"Ghi đề nghị tăng cường")}
        </div>;
      }):<p>Không có ca thiếu nhân sự dự kiến.</p>;
    })()}
    {section==="inventory"&&<>
      {!alertSupplies.length&&<p>Không có vật tư cần theo dõi.</p>}
      {alertSupplies.map(item=><div className="activity-row" key={item.id}><div><strong>{item.name}</strong><p>Tồn {fmt(item.stock)} {item.unit} · cung ứng {item.leadDays} ngày.</p></div>
        {can("order")?<button className="btn-primary" onClick={()=>openModal("order",{...item,suggestedQuantity:reorderQty(item,state.settings?.safetyDays)})}>Lập đề xuất mua</button>:record(`Đề nghị rà soát cung ứng ${item.name}: tồn ${item.stock} ${item.unit}, thời gian cung ứng ${item.leadDays} ngày.`,"Ghi đề nghị bổ sung")}
      </div>)}
      {can("approve")&&state.orders.filter(order=>order.status==="Chờ duyệt").map(order=><div className="activity-row" key={`order-${order.id}`}><div><strong>Đề xuất #{order.id} · {state.supplies.find(item=>item.id===order.supplyId)?.name}</strong><p>Số lượng {fmt(order.quantity)} · {money(order.estimatedCost)}</p></div>
        <button className="btn-primary" disabled={pending} onClick={()=>void save({type:"approve",id:order.id,status:"Đang xử lý"})}>Phê duyệt</button>
      </div>)}
    </>}
    {section==="equipment"&&<>
      {!alertEquipment.length&&<p>Không có thiết bị cần kiểm tra.</p>}
      {alertEquipment.map(item=><div className="activity-row" key={item.id}><div><strong>{item.name} · {item.code}</strong><p>{equipmentStatus(item)} · sử dụng {item.utilization}% · hạn {prettyDate(item.maintenanceDue)}</p></div>
        {can("equipment")?<button className="btn-primary" onClick={()=>openModal("equipment",item)}>Cập nhật thiết bị</button>:record(`Đề nghị kiểm tra thiết bị ${item.name} (${item.code}). Trạng thái: ${equipmentStatus(item)}, mức sử dụng ${item.utilization}%.`,"Ghi đề nghị kiểm tra")}
      </div>)}
    </>}
    {pending&&<p role="status">Đang lưu…</p>}
    {result!==null&&<p role={result?"status":"alert"}>{result?"Đã lưu và cập nhật số liệu.":"Chưa xác nhận được thay đổi. Kiểm tra số liệu trước khi thử lại."}</p>}
  </div>;
}

const responsePlans=[
  {id:"A",name:"Tiết kiệm",cost:"Thấp",time:"Trong ca",risk:"Nguồn lực nội bộ có thể không đủ",action:"Rà soát nguồn lực đang rảnh và ưu tiên cảnh báo cấp cao."},
  {id:"B",name:"Cân bằng",cost:"Trung bình",time:"Trong 24 giờ",risk:"Phụ thuộc khả năng tăng cường giữa các khoa",action:"Phối hợp tăng cường liên khoa và bổ sung vật tư có nguy cơ cạn."},
  {id:"C",name:"Mở rộng tối đa",cost:"Cao",time:"24–72 giờ",risk:"Cần xác nhận ngân sách và sức chứa dự phòng",action:"Xem xét mở thêm sức chứa được phép và huy động nguồn bổ sung."},
];

export function ForecastPage({state,navigate,pages,approve}:Props) {
  const [surge,setSurge]=useState(0);
  const [department,setDepartment]=useState("");
  const [plan,setPlan]=useState("");
  const [pending,setPending]=useState(false);
  const scope=state.departments.filter(d=>!department||String(d.id)===department);
  const scopeIds=new Set(scope.map(d=>d.id));
  const scopeName=department?scope[0]?.name??"Khoa đã chọn":"Toàn viện";
  const histories=scope.map(d=>departmentSeries(state,d.id));
  const coverage=histories.filter(series=>series.length>0).length;
  const today=localToday();
  const scenarioBaseline=(id:number)=>{
    const actual=state.arrivals.filter(row=>row.departmentId===id&&row.date===today);
    return actual.length?actual.reduce((sum,row)=>sum+row.count,0):forecast(state,id);
  };
  const allBaseline=state.departments.reduce((sum,d)=>sum+scenarioBaseline(d.id),0);
  const scopeBaseline=scope.reduce((sum,d)=>sum+scenarioBaseline(d.id),0);
  const trend=Array.from({length:7},(_,index)=>{
    const offset=index+1;
    const estimate=scope.reduce((sum,d)=>sum+forecast(state,d.id,offset),0);
    // Add the per-department deviations as a conservative historical band.
    const spread=histories.reduce((sum,series)=>{
      if(series.length<3)return sum;
      const mean=series.reduce((total,row)=>total+row.count,0)/series.length;
      return sum+Math.sqrt(series.reduce((total,row)=>total+(row.count-mean)**2,0)/(series.length-1));
    },0);
    const range=histories.every(series=>series.length>=3)&&coverage>0;
    return {date:prettyDate(localToday(offset)),estimate,low:range?Math.max(0,Math.floor(estimate-1.96*spread)):null,high:range?Math.ceil(estimate+1.96*spread):null};
  });
  const settings=state.settings??defaultSettings;
  const factor=1+surge/100;
  const gaps=staffPlan(state,localToday(1)).filter(shift=>scopeIds.has(shift.departmentId)).reduce((sum,shift)=>{
    const need=shiftRequirement(state,shift,factor,scenarioBaseline(shift.departmentId));
    return { doctors:sum.doctors+need.doctorGap,nurses:sum.nurses+need.nurseGap };
  },{doctors:0,nurses:0});
  const stockFactor=1+(surge/100)*(allBaseline?scopeBaseline/allBaseline:0);
  const restock=state.supplies.map(supply=>({
    ...supply,
    days:supplyDays({...supply,dailyUse:supply.dailyUse*stockFactor}),
    needed:Math.max(0,Math.ceil(supply.dailyUse*stockFactor*supply.leadDays)-supply.stock),
  })).filter(supply=>supply.needed>0).sort((a,b)=>a.days-b.days);
  const forecastRows=(multiplier:number)=>scope.map(d=>{
    const daily=Math.round(scenarioBaseline(d.id)*multiplier);
    const projected=Math.max(0,d.occupied+Math.round(daily*d.admissionRate/100)-Math.round(d.occupied/d.avgStayDays));
    return {...d,daily,projected,rate:pct(projected,d.beds),current:pct(d.occupied,d.beds)};
  });
  const rows=forecastRows(factor);
  const total=rows.reduce((a,d)=>a+d.daily,0);
  const totalBeds=rows.reduce((a,d)=>a+d.beds,0),occup=rows.reduce((a,d)=>a+d.projected,0);
  const bedGap=rows.reduce((sum,row)=>sum+Math.max(0,row.projected-row.occupied-freeBeds(row)),0);
  const chartData=rows.map(d=>({name:d.shortName,current:d.current,forecast:d.rate}));
  return <div className="page-stack">
    <div className="insight-hero"><div><span className="eyebrow dark"><Sparkles size={14}/> DECISION INTELLIGENCE</span><h2>Dự báo & đề xuất điều phối</h2><p>Mô hình thống kê minh bạch, có giải thích — phục vụ hỗ trợ quyết định, không tự động ra lệnh điều trị.</p></div><div className="insight-number"><span>Lượt dự kiến ngày mai</span><strong>{fmt(total)}</strong><small>Công suất dự kiến {pct(occup,totalBeds)}%</small></div></div>
    <div className="scenario-card"><div><h3>Mô phỏng khi số lượt bệnh nhân tăng</h3><p>Thử các mức tăng nhu cầu để xem ảnh hưởng đến giường, nhân lực và vật tư.</p><div className="overview-toggle" role="group" aria-label="Kịch bản có sẵn">{[0,20,40,60].map(value=><button key={value} aria-pressed={surge===value} onClick={()=>setSurge(value)}>{value===0?"Cơ sở":`+${value}%`}</button>)}</div></div><div className="scenario-control"><div><strong>Biến động nhu cầu</strong><b>+{surge}%</b></div><input aria-label="Mức tăng nhu cầu bệnh nhân" type="range" min="0" max="60" step="1" value={surge} onChange={e=>setSurge(Number(e.target.value))}/><div className="scenario-labels"><span>Kịch bản cơ sở</span><span>+60%</span></div></div><div className="scenario-result"><label className="form-field">Khoa chịu tác động<select value={department} onChange={event=>{setDepartment(event.target.value);setPlan("");}}><option value="">Toàn viện</option>{state.departments.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></label><span>Khoa dự kiến từ {settings.bedCritical}%</span><strong>{rows.filter(d=>d.rate>=settings.bedCritical).length}<small> / {rows.length}</small></strong></div></div>
    <div className="compact-metrics operation-impact"><div><span>Giường thiếu theo khoa</span><strong>{coverage?fmt(bedGap):"—"}</strong><small>{fmt(occup)} / {fmt(totalBeds)} giường dự kiến sử dụng</small></div><div><span>Nhân lực thiếu theo ca</span><strong>{fmt(gaps.doctors+gaps.nurses)}</strong><small>{gaps.doctors} bác sĩ · {gaps.nurses} điều dưỡng</small></div><div><span>Vật tư thiếu theo thời gian cung ứng</span><strong>{fmt(restock.length)}</strong><small>mặt hàng</small></div></div>
    <Panel title="Dự báo tiếp nhận 7 ngày tới" subtitle={`${scopeName} · ${coverage}/${scope.length} khoa có lịch sử trong kỳ dự báo`}>
      {coverage?<div className="chart-wrap taller"><ResponsiveContainer width="100%" height="100%"><LineChart data={trend}>
        <CartesianGrid strokeDasharray="4 4"/><XAxis dataKey="date"/><YAxis allowDecimals={false}/><Tooltip/><Legend/>
        <Line dataKey="estimate" name="Lượt dự kiến" stroke="#0d9488" strokeWidth={3}/>
        {trend[0].low!==null&&<><Line dataKey="low" name="Cận dưới tham khảo" stroke="#0284c7" strokeDasharray="5 4" dot={false}/><Line dataKey="high" name="Cận trên tham khảo" stroke="#0284c7" strokeDasharray="5 4" dot={false}/></>}
      </LineChart></ResponsiveContainer></div>:<p className="field-hint">Chưa có lịch sử tiếp nhận để lập dự báo cho phạm vi này.</p>}
      <p className="field-hint">Dải bất định tham khảo dùng ±1,96 độ lệch chuẩn lịch sử, với ít nhất 3 ngày có bản ghi ở mỗi khoa. Mô hình giữ nguyên định mức và phân bổ theo thứ trong tuần.</p>
    </Panel>
    <Panel title="So sánh phương án ứng phó" subtitle={`${scopeName} · Kịch bản +${surge}% · ${scopeBaseline} → ${total} lượt dự kiến`}>
      <div className="table-scroll"><table className="data-table"><thead><tr><th>Chọn</th><th>Phương án</th><th>Chi phí ước tính</th><th>Thời gian</th><th>Rủi ro</th></tr></thead>
      <tbody>{responsePlans.map(option=><tr key={option.id}><td><input type="radio" name="response-plan" aria-label={option.name} checked={plan===option.id} onChange={()=>setPlan(option.id)}/></td><td><strong>{option.id} · {option.name}</strong><p>{option.action}</p></td><td>{option.cost}</td><td>{option.time}</td><td>{option.risk}</td></tr>)}</tbody></table></div>
      {approve&&<button className="btn-primary" disabled={!plan||pending||!coverage} onClick={async()=>{
        const chosen=responsePlans.find(option=>option.id===plan);
        if(!chosen)return;
        setPending(true);
        try {if(await approve(`Phê duyệt phương án ${chosen.id} – ${chosen.name}. ${scopeName}, tăng ${surge}%, dự kiến ${total} lượt; thiếu ${bedGap} giường, ${gaps.doctors} vị trí bác sĩ, ${gaps.nurses} vị trí điều dưỡng và ${restock.length} mặt hàng. ${chosen.action}`))setPlan("");}
        finally {setPending(false);}
      }}>Phê duyệt phương án đã chọn</button>}
    </Panel>
    <Panel title="So sánh kịch bản nhu cầu" subtitle="Chọn một kịch bản để xem chi tiết theo khoa">
      <div className="operation-options">{[0,20,40].map(value=>{
        const plan=forecastRows(1+value/100);
        return <button key={value} aria-pressed={surge===value} onClick={()=>setSurge(value)}>
          <strong>{value===0?"Kịch bản cơ sở":`Lượt đến tăng ${value}%`}</strong>
          <span>{fmt(plan.reduce((sum,row)=>sum+row.daily,0))} lượt dự kiến</span>
          <span>{plan.filter(row=>row.rate>=settings.bedCritical).length} khoa từ ngưỡng cao</span>
        </button>;
      })}</div>
    </Panel>
    <div className="two-col dashboard-grid">
      <Panel title="Dự báo công suất giường" subtitle="So sánh hiện tại và ngày mai theo khoa">
        <div className="chart-wrap taller"><ResponsiveContainer width="100%" height="100%"><BarChart data={chartData} margin={{top:10,right:15,left:-20,bottom:3}} barGap={3} barCategoryGap="25%">
          <CartesianGrid stroke="#edf2f4" vertical={false} strokeDasharray="3 5"/><XAxis dataKey="name" axisLine={false} tickLine={false} tick={{fontSize:11,fill:"#667c8d"}}/><YAxis tickFormatter={v=>v+"%"} domain={[0,120]} axisLine={false} tickLine={false} tick={{fontSize:11,fill:"#91a1ae"}}/><Tooltip contentStyle={tooltipStyle} formatter={v=>[`${v}%`,""]}/><Legend wrapperStyle={{fontSize:12,paddingTop:12}}/><ReferenceLine y={settings.bedWarning} stroke="#e3a14f" strokeDasharray="5 5"/><Bar dataKey="current" name="Hiện tại" fill="#b8d8db" radius={[4,4,0,0]}/><Bar dataKey="forecast" name="Dự kiến" fill="#159b94" radius={[4,4,0,0]}/>
        </BarChart></ResponsiveContainer></div>
      </Panel>
      <Panel title="Danh sách khuyến nghị DSS" subtitle="Khuyến nghị cơ sở, chưa áp hệ số mô phỏng"><DecisionList state={state} navigate={navigate} pages={pages} limit={6}/></Panel>
    </div>
    <Panel title="Dự báo chi tiết theo chuyên khoa" subtitle="Kịch bản dùng lượt hôm nay đã ghi nhận, hoặc dự báo cơ sở nếu khoa chưa có bản ghi hôm nay">
      <div className="table-scroll"><table className="data-table"><thead><tr><th>Chuyên khoa</th><th>Giường hiện tại</th><th>Lượt đến dự kiến</th><th>Giường ngày mai</th><th>Mức cảnh báo</th></tr></thead><tbody>
        {rows.map(d=><tr key={d.id}><td><span className="table-primary"><span className="small-color-dot" style={{background:d.color}}/>{d.name}</span></td><td>{d.occupied}/{d.beds}</td><td><strong>{d.daily}</strong></td><td>{d.projected}/{d.beds} <span className="muted">({d.rate}%)</span></td><td><Status risk={bedRisk(d.rate,settings)}/></td></tr>)}
      </tbody></table></div>
    </Panel>
    <Panel title="Tác động lên nhân lực và vật tư" subtitle="Giả định mức tiêu thụ mỗi ngày tăng cùng tỷ lệ lượt đến.">
      <div className="dialog-body">
        <p>Ngày mai dự kiến thiếu {gaps.doctors} lượt bác sĩ và {gaps.nurses} lượt điều dưỡng theo ca.</p>
        {restock.length ? <ul>{restock.map(item=><li key={item.id}>{item.name}: còn khoảng {item.days.toFixed(2)} ngày, thiếu {fmt(item.needed)} {item.unit} trong thời gian chờ cung ứng.</li>)}</ul> : <p>Tồn kho đáp ứng thời gian chờ cung ứng trong kịch bản đã chọn.</p>}
      </div>
    </Panel>
    <div className="method-card"><div className="method-icon"><Lightbulb size={20}/></div><div><h3>Cách hệ thống đưa ra dự báo</h3><p><b>Bước 1.</b> Tính trung bình 3 ngày gần nhất (trọng số 65%) và 7 ngày trước đó (35%). <b>Bước 2.</b> Điều chỉnh hệ số thứ trong tuần mô phỏng. <b>Bước 3.</b> Ước tính tải giường = hiện tại + lượt dự kiến × tỷ lệ nhập viện − số xuất viện ước tính (số đang nằm / ngày nằm trung bình). <b>Bước 4.</b> Cảnh báo khi công suất dự kiến từ {settings.bedWarning}% (theo dõi) hoặc {settings.bedCritical}% (cao). Đây là thuật toán thống kê minh họa, chưa phải mô hình AI học máy được kiểm định lâm sàng; cần dữ liệu thực và hiệu chỉnh trước khi ứng dụng.</p></div></div>
  </div>;
}
