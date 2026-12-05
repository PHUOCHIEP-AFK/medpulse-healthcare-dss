"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Activity, ArrowRight, BarChart3, Bell, BedDouble, Boxes, CalendarDays, Check, ChevronDown, ChevronLeft, ClipboardList, Download, HeartPulse, Info, LayoutDashboard, LoaderCircle, Menu, PackageCheck, Search, Settings2, ShieldCheck, SlidersHorizontal, Sparkles, Stethoscope, UsersRound, Wrench, X } from "lucide-react";
import { Dashboard, ForecastPage, OverviewDialog } from "../components/dss-dashboard";
import { BedsPage, EquipmentPage, InventoryPage, ReportsPage, StaffPage } from "../components/dss-operations";
import { ReceptionEntry } from "../components/reception-entry";
import { DssWorkbench } from "../components/dss-workbench";
import { AccountsPage, SignIn, type Account } from "../components/medpulse-accounts";
import { DepartmentForm, SettingsForm, StaffProfiles } from "../components/medpulse-administration";
import access from "../lib/access.json";
import { MedPulseLogo } from "../components/medpulse-logo";
import { actualState, analytics, decisions, downloadCsv, fmt, localToday, money, prettyDate, departmentSeries, shiftRequirement, reorderQty, type Department, type Equipment, type StaffShift, type State, type Supply } from "../lib/dss";

const navigation=[
  {id:"overview",label:"Tổng quan vận hành",icon:LayoutDashboard},
  {id:"beds",label:"Điều phối giường bệnh",icon:BedDouble},
  {id:"staff",label:"Nhân sự và ca trực",icon:UsersRound},
  {id:"inventory",label:"Kho thuốc và vật tư",icon:Boxes},
  {id:"equipment",label:"Theo dõi thiết bị y tế",icon:Activity},
  {id:"reports",label:"Báo cáo thống kê",icon:BarChart3},
  {id:"forecast",label:"Dự báo & Hỗ trợ DSS",icon:Sparkles},
];
type Modal = { type:string;item:unknown };
const pageDetails:Record<string,{title:string;subtitle:string}>={
  overview:{title:"Tổng quan vận hành",subtitle:"Trung tâm giám sát & điều phối tải bệnh viện"},
  beds:{title:"Điều phối giường",subtitle:"Quản lý công suất và phân bổ giường bệnh"},
  staff:{title:"Nhân sự & ca trực",subtitle:"Kế hoạch phân công theo nhu cầu dự kiến"},
  inventory:{title:"Kho thuốc & vật tư",subtitle:"Theo dõi tồn kho và kế hoạch cung ứng"},
  equipment:{title:"Thiết bị y tế",subtitle:"Hiệu suất sử dụng và tình trạng vận hành"},
  reports:{title:"Báo cáo DSS",subtitle:"Thống kê và phân tích hỗ trợ quyết định"},
  forecast:{title:"Dự báo & đề xuất",subtitle:"Thông tin ưu tiên cho nhà quản lý"},
  accounts:{title:"Tài khoản & phân quyền",subtitle:"Quản lý quyền truy cập MedPulse"},
};

export default function Home() {
  const [account,setAccount]=useState<Account|null>(null);
  const [switchRole,setSwitchRole]=useState<Account["role"]>();
  const [checkingSession,setCheckingSession]=useState(true);
  const [state,setState]=useState<State|null>(null);
  const [active,setActive]=useState("overview");
  const [priorityView,setPriorityView]=useState(false);
  const [receptionDate,setReceptionDate]=useState<string|null>(null);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const [toast,setToast]=useState<{message:string;ok:boolean}|null>(null);
  const [mobileMenu,setMobileMenu]=useState(false);
  const [sidebarSettings,setSidebarSettings]=useState(false);
  const [modal,setModal]=useState<Modal|null>(null);
  const [draft,setDraft]=useState<Record<string,string>>({});
  const [staffIds,setStaffIds]=useState<number[]>([]);
  const contentRef=useRef<HTMLElement|null>(null);
  const permissions=account?access[account.role]:null;
  const can=(action:string)=>permissions?.actions.includes(action)??false;
  const startSession=useCallback((user:Account)=>{
    setActive(access[user.role].pages[0]);
    setPriorityView(false);
    setReceptionDate(null);
    setAccount(user);
    setSwitchRole(undefined);
  },[]);

  const load=useCallback(async(initial=false)=>{
    try {
      if(initial) setLoading(true);
      const res=await fetch("/api/sql/state",{cache:"no-store"});
      if(res.status===401){setAccount(null);setState(null);return false;}
      const data=await res.json() as State&{error?:string;apiVersion?:number};
      if(!res.ok) throw new Error(data.error??"Không tải được dữ liệu");
      if(data.apiVersion!==3) throw new Error("Hãy khởi động lại SQL Server API để sử dụng phân quyền.");
      setState(data);setError("");return data;
    } catch(e) {setError(e instanceof Error?e.message:"Có lỗi xảy ra");return false;}
    finally {setLoading(false);}
  },[]);
  useEffect(()=>{
    fetch("/api/sql/session",{cache:"no-store"})
      .then(async response=>{if(response.ok)startSession(await response.json() as Account);})
      .catch(()=>{})
      .finally(()=>setCheckingSession(false));
  },[startSession]);
  useEffect(()=>{if(account)void load(true);},[account,load]);
  const refreshMinutes=state?.settings?.refreshMinutes??5;
  useEffect(()=>{
    if(!account||busy)return;
    const timer=setInterval(()=>{if(!document.hidden)void load();},refreshMinutes*60_000);
    return ()=>clearInterval(timer);
  },[account,busy,load,refreshMinutes]);
  useEffect(()=>{if(toast){const t=setTimeout(()=>setToast(null),4200);return ()=>clearTimeout(t)}},[toast]);

  const navigate=(page:string,priority=false)=>{if(!permissions?.pages.includes(page))return;setPriorityView(priority);setActive(page);setMobileMenu(false);contentRef.current?.scrollTo({top:0,behavior:"smooth"});};
  const logout=async()=>{
    try {
      const response=await fetch("/api/sql/logout",{method:"POST"});
      if(!response.ok)throw new Error();
      setState(null);setAccount(null);setModal(null);setToast(null);
    } catch {setSwitchRole(undefined);setToast({ok:false,message:"Đăng xuất thất bại. Vui lòng thử lại."});}
  };
  const mutate=async(payload:Record<string,unknown>)=>{
    setBusy(true);
    try {
      const r=await fetch("/api/sql/state",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
      if(r.status===401){setAccount(null);setState(null);setModal(null);return false;}
      const data=await r.json() as {error?:string;action?:string};
      if(!r.ok) throw new Error(data.error??"Không lưu được thay đổi");
      const refreshed=await load();
      if(!refreshed) throw new Error("Đã gửi thay đổi nhưng chưa xác minh được dữ liệu. Kiểm tra phiên bản backend và tải lại trang.");
      if(payload.type==="arrival"){
        const actualRows=actualState(refreshed).arrivals.filter(row=>row.departmentId===payload.departmentId&&row.date===payload.date&&row.shift===payload.shift);
        if(!actualRows.length||actualRows.reduce((sum,row)=>sum+row.count,0)!==payload.count)
          throw new Error("API đã nhận yêu cầu nhưng số thực tế tải lại chưa khớp. Hãy khởi động lại backend và kiểm tra SQL Server.");
      }
      setToast({ok:true,message:data.action?data.action+" thành công":"Đã cập nhật thành công"});
      setBusy(false);return true;
    } catch(e) {setToast({ok:false,message:e instanceof Error?e.message:"Đã có lỗi xảy ra"});return false;}
    finally {setBusy(false);}
  };
  const approve=can("decision")?(detail:string)=>mutate({type:"decision",detail}):undefined;
  const openModal=(type:string,item:unknown)=>{
    if(!can(type))return;
    setModal({type,item});
    if(type==="arrival") setDraft({departmentId:String(state?.departments[0]?.id??""),date:localToday(),shift:"Sáng",count:"30"});
    if(type==="beds") {const d=item as Department;setDraft({occupied:String(d.occupied)});}
    if(type==="stock") setDraft({operation:"in",quantity:"50"});
    if(type==="order") {const s=item as Supply&{suggestedQuantity?:number};setDraft({quantity:String(Math.min(100000,Math.max(1,s.suggestedQuantity??reorderQty(s))))});}
    if(type==="shift") {
      const shift=item as StaffShift;
      const ids=state?.staffAssignments?.filter(row=>row.shiftId===shift.id).map(row=>row.staffId)??[];
      setStaffIds(ids);
      setDraft({doctors:String(shift.doctors),nurses:String(shift.nurses),staffMode:ids.length?"roster":"totals"});
    }
    if(type==="equipment") {const e=item as Equipment;setDraft({utilization:String(e.utilization),status:e.status,lastMaintenance:e.lastMaintenance??""});}
  };
  const selectedShift=modal?.type==="shift"?modal.item as StaffShift:null;
  const shiftNeed=state&&selectedShift?shiftRequirement(state,selectedShift):null;
  const shiftRoster=selectedShift&&state?(state.staffProfiles??[]).filter(person=>{
    if(staffIds.includes(person.id))return true;
    if(!person.active)return false;
    const conflict=(state.staffAssignments??[]).some(assignment=>assignment.staffId===person.id&&state.shifts.some(shift=>shift.id===assignment.shiftId&&shift.date===selectedShift.date&&shift.shift===selectedShift.shift));
    if(conflict)return false;
    if(person.departmentId===selectedShift.departmentId)return true;
    const home=state.departments.find(department=>department.id===person.departmentId);
    const gap=person.profession==="Bác sĩ"?shiftNeed?.doctorGap:shiftNeed?.nurseGap;
    return !!gap&&!!home&&home.beds>0&&home.occupied/home.beds<((state.settings?.bedWarning??85)/100)&&departmentSeries(state,home.id).length>0;
  }):[];
  const reinforcement=!!selectedShift&&staffIds.some(id=>state?.staffProfiles?.some(person=>person.id===id&&person.departmentId!==selectedShift.departmentId));
  const submitModal=async(e:React.FormEvent)=>{
    e.preventDefault();if(!modal)return;
    let payload:Record<string,unknown>={};
    if(modal.type==="arrival")payload={type:"arrival",departmentId:Number(draft.departmentId),date:draft.date,shift:draft.shift,count:Number(draft.count)};
    if(modal.type==="beds")payload={type:"beds",id:(modal.item as Department).id,occupied:Number(draft.occupied)};
    if(modal.type==="stock")payload={type:"stock",id:(modal.item as Supply).id,delta:Number(draft.quantity)*(draft.operation==="out"?-1:1)};
    if(modal.type==="order")payload={type:"order",id:(modal.item as Supply).id,quantity:Number(draft.quantity)};
    if(modal.type==="shift")payload={type:"shift",id:(modal.item as StaffShift).id,departmentId:(modal.item as StaffShift).departmentId,date:(modal.item as StaffShift).date,shift:(modal.item as StaffShift).shift,doctors:Number(draft.doctors),nurses:Number(draft.nurses),staffIds:draft.staffMode==="roster"?staffIds:[],reinforcement:draft.staffMode==="roster"&&reinforcement};
    if(modal.type==="equipment")payload={type:"equipment",id:(modal.item as Equipment).id,utilization:Number(draft.utilization),status:draft.status,lastMaintenance:draft.lastMaintenance||null};
    if(await mutate(payload))setModal(null);
  };
  const exportOverview=()=>{
    if(!state)return;
    const a=analytics(actualState(state)),d=decisions(actualState(state));
    downloadCsv(`healthcare-dss-tong-quan-${localToday()}.csv`,[
      ["CHỈ SỐ","GIÁ TRỊ"],["Tiếp nhận hôm nay",a.arrivalsToday],["Giường sử dụng",a.occupied],["Tổng giường",a.beds],["Công suất (%)",a.occupancy],["Vật tư cảnh báo",a.supplyAlerts.length],["Thiếu vị trí nhân sự ngày mai",a.staffGap],
      [],["CẢNH BÁO","CHI TIẾT"],...d.map(x=>[x.title,x.detail])
    ]);
  };
  const operationalState=state?actualState(state):null;
  const a=operationalState?analytics(operationalState):null;
  const priorities=operationalState?decisions(operationalState):[];
  const alerts=priorities.length;
  const badges:Record<string,string>={};
  if(a?.bedAlerts.length)badges.beds=`${Math.max(...a.bedAlerts.map(dept=>Math.round(dept.occupied/dept.beds*1000)/10))}%`;
  if(a?.staffGap)badges.staff=String(a.staffGap);
  if(a?.supplyAlerts.length)badges.inventory=String(a.supplyAlerts.length);
  const equipmentAlerts=priorities.filter(item=>item.section==="equipment").length;
  if(equipmentAlerts)badges.equipment=String(equipmentAlerts);
  if(alerts)badges.forecast=String(alerts);
  if(checkingSession)return <main className="loading-surface">Đang kiểm tra phiên đăng nhập…</main>;
  if(!account||!permissions)return <SignIn onLogin={startSession} expectedRole={switchRole}/>;
  const homePage=permissions.pages.includes("overview")?"overview":permissions.pages[0];
  return <div className={`app-shell ${active==="overview"?"overview-shell":""}`}>
    {mobileMenu&&<div className="mobile-overlay" onClick={()=>setMobileMenu(false)}/>}
    <aside id="app-sidebar" className={`sidebar medpulse-sidebar ${mobileMenu?"mobile-open":""}`} aria-label="Điều hướng MedPulse">
      <div className="sidebar-header">
        <div className="brand"><button type="button" className="sidebar-home" aria-label={pageDetails[homePage].title} onClick={()=>navigate(homePage)}><MedPulseLogo sidebar/></button><button className="mobile-close" aria-label="Đóng menu" onClick={()=>setMobileMenu(false)}><X size={20}/></button></div>
        <div className="workspace-tag"><span className="workspace-icon"><UsersRound size={17} aria-hidden="true"/></span><div><strong>NHÓM 4</strong><small>Hệ hỗ trợ ra quyết định Điều phối Tải bệnh viện &amp; Vật tư Y tế</small></div></div>
      </div>
      <div className="sidebar-navigation">
        <nav className="nav-list" aria-label="Chức năng nghiệp vụ">{navigation.map(({id,label,icon:Icon})=>permissions.pages.includes(id)&&<button key={id} className={`nav-link ${active===id?"selected":""}`} aria-current={active===id?"page":undefined} onClick={()=>navigate(id)}><Icon size={16} aria-hidden="true"/><span>{label}</span>{id==="forecast"?<b className="nav-count nav-count-forecast">What-if</b>:badges[id]&&<b className={`nav-count nav-count-${id}`}>{badges[id]}</b>}</button>)}</nav>
        {(can("settings")||permissions.pages.includes("accounts"))&&<div className="sidebar-admin">
          <div className="sidebar-title">Quản trị & tham số (Mục 1)</div>
          <nav className="nav-list" aria-label="Quản trị và tham số">
            {can("settings")&&<button className="nav-link" disabled={!state} onClick={()=>{setMobileMenu(false);setSidebarSettings(true);}}><SlidersHorizontal size={16} aria-hidden="true"/><span>Cấu hình ngưỡng cảnh báo</span></button>}
            {permissions.pages.includes("accounts")&&<button className={`nav-link ${active==="accounts"?"selected":""}`} aria-current={active==="accounts"?"page":undefined} onClick={()=>navigate("accounts")}><ShieldCheck size={16} aria-hidden="true"/><span>Tài khoản & phân quyền</span></button>}
          </nav>
        </div>}
      </div>
      <div className="sidebar-bottom sidebar-user"><div className="sidebar-role"><span>VAI TRÒ ĐANG ĐĂNG NHẬP</span><select aria-label="Chuyển vai trò bằng tài khoản khác" value={account.role} disabled={busy} onChange={event=>{setSwitchRole(event.target.value as Account["role"]);void logout();}}>{Object.entries(access).map(([role,config])=><option key={role} value={role}>{config.label}</option>)}</select></div><div className="sidebar-user-row"><div className="sidebar-initials">{account.username.slice(0,2).toUpperCase()}</div><div><strong>{account.username}</strong><small>{permissions.label}</small></div><button className="small-action" disabled={busy} onClick={()=>void logout()}>Đăng xuất</button></div></div>
    </aside>
    <div className="main-shell">
      <header className="topbar">
        <div className="topbar-left"><button className="hamburger" onClick={()=>setMobileMenu(true)} aria-label="Mở menu"><Menu size={22}/></button><div><div className="crumb"><span>Điều hành bệnh viện</span><ChevronLeft size={14} className="crumb-chevron"/><strong>{pageDetails[active].title}</strong></div>{active==="overview"&&<p className="overview-top-caption">Trung tâm giám sát chỉ số toàn viện và cảnh báo ưu tiên</p>}</div></div>
        <div className="topbar-right">{active==="overview"&&<span className="fresh-label overview-live"><span className="live-dot"/>{state?"SQL Server · Đã kết nối":"SQL Server · Chưa kết nối"}</span>}<div className="today-label"><CalendarDays size={16}/><span>{new Date().toLocaleDateString("vi-VN",{timeZone:"Asia/Ho_Chi_Minh",weekday:"long",day:"2-digit",month:"2-digit",year:"numeric"})}</span></div>{permissions.pages.includes("forecast")&&<button className="notification" title="Xem cảnh báo" aria-label={`Xem cảnh báo (${alerts})`} onClick={()=>navigate("forecast")}><Bell size={19}/>{alerts>0&&<b className="overview-notification-count">{alerts}</b>}</button>}{active==="overview"&&<button className="btn-outline overview-export" onClick={exportOverview} disabled={!state}><Download size={15}/> Xuất tổng quan</button>}</div>
      </header>
      <main className="main-content" ref={contentRef}>
        <div className={`content-inner ${active==="overview"?"overview-content":active==="accounts"?"":"operations-content"}`}>
          {active!=="overview"&&<div className="page-topline"><div><div className="overline">HỆ THỐNG HỖ TRỢ RA QUYẾT ĐỊNH <span>·</span> HEALTHCARE DSS</div><h1>{pageDetails[active].title}</h1><p>{pageDetails[active].subtitle}</p></div><div className="topline-actions"><span className="fresh-label"><span className="live-dot"/> {state ? "SQL Server · Đã kết nối" : "SQL Server · Chưa kết nối"}</span></div></div>}
          {loading?<div className="loading-surface"><div className="loading-emblem"><HeartPulse size={31}/></div><LoaderCircle size={22} className="spin"/><h3>Đang chuẩn bị trung tâm điều phối</h3><p>Đang tải dữ liệu vận hành từ SQL Server.</p></div>
          :error?<div className="loading-surface"><div className="loading-emblem error"><Info size={28}/></div><h3>Chưa thể tải hệ thống</h3><p>{error}</p><button className="btn-primary" onClick={()=>load(true)}>Thử lại</button></div>
          :state&&<>
            {active==="overview"&&<Dashboard state={operationalState!} approve={approve} navigate={navigate} pages={permissions.pages} canEnterArrival={can("arrival")} onReception={setReceptionDate} canConfigure={can("settings")} mutate={mutate} can={can} openModal={openModal}/>}
            {active==="beds"&&<BedsPage priority={priorityView} state={operationalState!} openModal={openModal} navigate={navigate} mutate={mutate} can={can}/>}
            {active==="staff"&&<StaffPage priority={priorityView} state={operationalState!} openModal={openModal} navigate={navigate} mutate={mutate} can={can}/>}
            {active==="inventory"&&<InventoryPage priority={priorityView} state={operationalState!} openModal={openModal} navigate={navigate} mutate={mutate} can={can}/>}
            {active==="equipment"&&<EquipmentPage priority={priorityView} state={operationalState!} openModal={openModal} navigate={navigate} mutate={mutate} can={can}/>}
            {active==="reports"&&<ReportsPage state={operationalState!} openModal={openModal} navigate={navigate} mutate={mutate}/>}
            {active==="accounts"&&<><AccountsPage username={account.username} onSessionEnded={()=>{setState(null);setAccount(null);}}/><SettingsForm state={state} mutate={mutate}/></>}
            {active==="beds"&&can("department")&&<DepartmentForm state={state} mutate={mutate}/>}
            {active==="staff"&&can("staff-profile")&&<StaffProfiles state={state} mutate={mutate}/>}
            {active==="forecast"&&<ForecastPage state={operationalState!} approve={approve} navigate={navigate} pages={permissions.pages}/>}{active!=="overview"&&active!=="accounts"&&<DssWorkbench key={active} section={active} state={operationalState!} mutate={mutate} can={can}/>}
          </>}
          <footer className="footer"><span>© 2026 MedPulse · Healthcare DSS N4</span><span>Phiên bản trình diễn 1.0 <i/> Chỉ dùng cho học tập và mô phỏng</span></footer>
        </div>
      </main>
    </div>
    {active==="overview"&&receptionDate&&state&&<OverviewDialog title="Tiếp nhận theo ca" wide onClose={()=>setReceptionDate(null)}><ReceptionEntry state={state} initialDate={receptionDate} mutate={can("arrival")?mutate:undefined}/></OverviewDialog>}
    {sidebarSettings&&state&&can("settings")&&<OverviewDialog title="Cấu hình ngưỡng cảnh báo" onClose={()=>setSidebarSettings(false)}><SettingsForm state={state} mutate={async payload=>{const ok=await mutate(payload);if(ok)setSidebarSettings(false);return ok;}}/></OverviewDialog>}
    {modal&&<div className="dialog-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget&&!busy)setModal(null)}}>
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="dialog-title">
        <div className="dialog-head"><div><span className="overline">CẬP NHẬT HỆ THỐNG</span><h2 id="dialog-title">{modal.type==="arrival"?"Nhập lượt tiếp nhận":modal.type==="beds"?"Điều chỉnh tải giường":modal.type==="stock"?"Nhập / xuất kho":modal.type==="order"?"Tạo đề xuất mua":modal.type==="shift"?"Phân bổ nhân sự ca trực":"Cập nhật thiết bị"}</h2></div><button className="icon-button" onClick={()=>setModal(null)} disabled={busy} aria-label="Đóng"><X size={20}/></button></div>
        <form onSubmit={submitModal}>
          <div className="dialog-body">
            {modal.type==="arrival"&&<><h3>Nhập lượt tiếp nhận</h3><label className="form-field">Khoa<select required value={draft.departmentId} onChange={e=>setDraft({...draft,departmentId:e.target.value})}>{state?.departments.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></label><label className="form-field">Ngày<input required type="date" value={draft.date} onChange={e=>setDraft({...draft,date:e.target.value})}/></label><label className="form-field">Ca<select value={draft.shift} onChange={e=>setDraft({...draft,shift:e.target.value})}>{["Sáng","Chiều","Đêm"].map(s=><option key={s}>{s}</option>)}</select></label><label className="form-field">Tổng lượt trong ca<input required type="number" min="0" max="100000" value={draft.count} onChange={e=>setDraft({...draft,count:e.target.value})}/></label><p className="field-hint">Số nhập thay thế tổng lượt của khoa, ngày và ca đã chọn; không cộng thêm.</p></>}
            {modal.type==="beds"&&<><p className="dialog-context">{(modal.item as Department).name} · Sức chứa tối đa {(modal.item as Department).beds} giường</p><label className="form-field">Số giường đang sử dụng<input required type="number" min="0" max={(modal.item as Department).beds} value={draft.occupied??""} onChange={e=>setDraft({...draft,occupied:e.target.value})}/></label><p className="field-hint">Nhập số giường đang có bệnh nhân. Hệ thống sẽ tính lại công suất và cảnh báo.</p></>}
            {modal.type==="stock"&&<><p className="dialog-context">{(modal.item as Supply).name} · Tồn hiện tại {fmt((modal.item as Supply).stock)} {(modal.item as Supply).unit}</p><label className="form-field">Loại giao dịch<select value={draft.operation??"in"} onChange={e=>setDraft({...draft,operation:e.target.value})}><option value="in">Nhập thêm vào kho</option><option value="out">Xuất khỏi kho</option></select></label><label className="form-field">Số lượng<input required type="number" min="1" max={draft.operation==="out"?(modal.item as Supply).stock:100000} value={draft.quantity??""} onChange={e=>setDraft({...draft,quantity:e.target.value})}/></label></>}
            {modal.type==="order"&&<><p className="dialog-context">{(modal.item as Supply).name} · NCC: {(modal.item as Supply).supplier}</p><label className="form-field">Số lượng đề xuất<input required type="number" min="1" max="100000" value={draft.quantity??""} onChange={e=>setDraft({...draft,quantity:e.target.value})}/></label><div className="estimate-box"><span>Chi phí ước tính</span><strong>{money(Number(draft.quantity||0)*(modal.item as Supply).unitPrice)}</strong><small>Đơn giá mô phỏng · không gửi nhà cung cấp</small></div></>}
            {modal.type==="shift"&&<><p className="dialog-context">{state?.departments.find(d=>d.id===(modal.item as StaffShift).departmentId)?.name} · Ca {(modal.item as StaffShift).shift} · {prettyDate((modal.item as StaffShift).date)}</p><label className="form-field">Cách phân công<select value={draft.staffMode} onChange={e=>setDraft({...draft,staffMode:e.target.value})}><option value="totals">Nhập số lượng theo chức danh</option><option value="roster">Chọn nhân sự từ hồ sơ</option></select></label>
              {draft.staffMode==="roster"?<fieldset><legend>Nhân sự trong ca</legend>
                {shiftRoster.map(person=><label className="reception-staff-option" key={person.id}>
                  <input type="checkbox" checked={staffIds.includes(person.id)} onChange={e=>setStaffIds(previous=>e.target.checked?[...previous,person.id]:previous.filter(id=>id!==person.id))}/> {person.name} · {person.profession}{person.departmentId!==selectedShift?.departmentId&&` · Tăng cường từ ${state?.departments.find(department=>department.id===person.departmentId)?.name??"khoa khác"}`}
                </label>)}
                {!staffIds.length&&<p className="field-hint">Chọn ít nhất một người hoặc chuyển sang nhập số lượng.</p>}
              </fieldset>:<div className="form-row"><label className="form-field">Số bác sĩ<input required type="number" min="0" max="100" value={draft.doctors??""} onChange={e=>setDraft({...draft,doctors:e.target.value})}/></label><label className="form-field">Số điều dưỡng<input required type="number" min="0" max="200" value={draft.nurses??""} onChange={e=>setDraft({...draft,nurses:e.target.value})}/></label></div>}</>}
            {modal.type==="equipment"&&<><p className="dialog-context">{(modal.item as Equipment).name} · {(modal.item as Equipment).code}</p><label className="form-field">Tình trạng<select value={draft.status??""} onChange={e=>setDraft({...draft,status:e.target.value})}>{["Đang hoạt động","Sẵn sàng","Đang sửa chữa","Bảo trì","Ngưng hoạt động"].map(x=><option key={x}>{x}</option>)}</select></label><label className="form-field">Hiệu suất sử dụng (%)<input required type="number" min="0" max="100" value={draft.utilization??""} onChange={e=>setDraft({...draft,utilization:e.target.value})}/></label><label className="form-field">Bảo trì gần nhất<input type="date" max={localToday()} value={draft.lastMaintenance??""} onChange={e=>setDraft({...draft,lastMaintenance:e.target.value})}/></label></>}
          </div>
          <div className="dialog-actions"><button type="button" className="btn-outline" onClick={()=>setModal(null)} disabled={busy}>Hủy</button><button type="submit" className="btn-primary" disabled={busy||(modal.type==="shift"&&draft.staffMode==="roster"&&!staffIds.length)}>{busy?<LoaderCircle size={17} className="spin"/>:<Check size={17}/>} {modal.type==="order"?"Tạo đề xuất":modal.type==="shift"&&draft.staffMode==="roster"&&reinforcement?"Phê duyệt điều động":"Lưu thay đổi"}</button></div>
        </form>
      </div>
    </div>}
    {toast&&<div className={`toast ${toast.ok?"success":"error"}`} role="status">{toast.ok?<Check size={18}/>:<Info size={18}/>}<span>{toast.message}</span><button onClick={()=>setToast(null)} aria-label="Đóng thông báo"><X size={14}/></button></div>}
  </div>;
}
