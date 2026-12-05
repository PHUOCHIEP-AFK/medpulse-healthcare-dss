"use client";

import { useState, type FormEvent } from "react";
import { localToday, defaultSettings, type State, type StaffProfile } from "../lib/dss";
import { Panel } from "./dss-ui";

type Props = { state: State; mutate: (payload: Record<string, unknown>) => Promise<boolean> };

export function SettingsForm({ state, mutate }: Props) {
  const settings = state.settings ?? defaultSettings;
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    await mutate({
      type: "settings", bedWarning: Number(fields.get("bedWarning")),
      bedCritical: Number(fields.get("bedCritical")), historyDays: Number(fields.get("historyDays")),
      safetyDays: Number(fields.get("safetyDays")), refreshMinutes: Number(fields.get("refreshMinutes")),
    });
  }
  return <Panel title="Tham số vận hành" subtitle="Thiết lập ngưỡng công suất giường và khoảng lịch sử dùng để dự báo.">
    <form className="dialog-body" onSubmit={submit}>
      <label className="form-field">Theo dõi từ (%)<input name="bedWarning" type="number" min={1} max={99} required defaultValue={settings.bedWarning}/></label>
      <label className="form-field">Cảnh báo cao từ (%)<input name="bedCritical" type="number" min={2} max={100} required defaultValue={settings.bedCritical}/></label>
      <label className="form-field">Số ngày lịch sử dự báo<input name="historyDays" type="number" min={3} max={60} required defaultValue={settings.historyDays}/></label>
      <label className="form-field">Ngày dự trữ an toàn<input name="safetyDays" type="number" min={0} max={365} required defaultValue={settings.safetyDays??4}/></label>
      <label className="form-field">Chu kỳ cập nhật dữ liệu (phút)<input name="refreshMinutes" type="number" min={1} max={120} required defaultValue={settings.refreshMinutes??5}/></label>
      <button className="btn-primary">Lưu tham số</button>
    </form>
  </Panel>;
}

export function DepartmentForm({ state, mutate }: Props) {
  const [id, setId] = useState(state.departments[0]?.id);
  const department = state.departments.find(row => row.id === id);
  const adding=id===0||!department;
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    await mutate({ type: "department", id:adding?0:id, name: fields.get("name"), shortName: fields.get("shortName"), beds: Number(fields.get("beds")) });
  }
  return <Panel title="Danh mục chuyên khoa">
    <form className="dialog-body" key={id} onSubmit={submit}>
      <label className="form-field">Chuyên khoa<select value={adding?0:id} onChange={event => setId(Number(event.target.value))}>
        <option value={0}>Thêm chuyên khoa</option>
        {state.departments.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
      </select></label>
      <label className="form-field">Tên khoa<input name="name" required maxLength={100} defaultValue={department?.name??""}/></label>
      <label className="form-field">Tên ngắn<input name="shortName" required maxLength={30} defaultValue={department?.shortName??""}/></label>
      <label className="form-field">Tổng số giường<input name="beds" type="number" min={department?.occupied??0} max={10000} required defaultValue={department?.beds??0}/></label>
      <button className="btn-primary">Lưu khoa</button>
    </form>
  </Panel>;
}

export function StaffProfiles({ state, mutate }: Props) {
  const [selected, setSelected] = useState<StaffProfile | null>(null);
  const [rosterDate,setRosterDate]=useState(localToday());
  const [rosterShift,setRosterShift]=useState("Sáng");
  const shiftIds=new Set(state.shifts.filter(row=>row.date===rosterDate&&row.shift===rosterShift).map(row=>row.id));
  const onDuty=new Set((state.staffAssignments??[]).filter(row=>shiftIds.has(row.shiftId)).map(row=>row.staffId));
  const [saving, setSaving] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    setSaving(true);
    try {
      if (await mutate({
        type: "staff-profile", id: selected?.id ?? 0, name: fields.get("name"), profession: fields.get("profession"),
        departmentId: Number(fields.get("departmentId")), active: fields.has("active"),
      })) {
        form.reset();
        setSelected(null);
      }
    } finally { setSaving(false); }
  }
  return <Panel title="Hồ sơ nhân sự" action={<div className="filter-row"><label className="filter-select"><input aria-label="Ngày xem hồ sơ trực" type="date" value={rosterDate} onChange={event=>setRosterDate(event.target.value)}/></label><label className="filter-select"><select aria-label="Ca xem hồ sơ trực" value={rosterShift} onChange={event=>setRosterShift(event.target.value)}>{["Sáng","Chiều","Đêm"].map(value=><option key={value}>{value}</option>)}</select></label></div>}>
    <div className="table-scroll"><table className="data-table">
      <thead><tr><th>Họ tên</th><th>Chức danh</th><th>Khoa</th><th>Công tác</th><th>Thao tác</th></tr></thead>
      <tbody>{(state.staffProfiles ?? []).map(row => <tr key={row.id}>
        <td>{row.name}</td><td>{row.profession}</td><td>{state.departments.find(dept => dept.id === row.departmentId)?.name}</td>
        <td>{onDuty.has(row.id) ? "Có lịch trực" : row.active ? "Chưa phân công ca" : "Ngừng công tác"}</td>
        <td><button className="small-action" disabled={saving} onClick={() => setSelected(row)}>Chỉnh sửa</button></td>
      </tr>)}</tbody>
    </table></div>
    <form className="dialog-body" key={selected?.id ?? 0} onSubmit={submit}>
      <h3>{selected ? "Chỉnh sửa hồ sơ" : "Thêm hồ sơ"}</h3>
      <label className="form-field">Họ tên<input name="name" required maxLength={100} defaultValue={selected?.name}/></label>
      <label className="form-field">Chức danh<select name="profession" defaultValue={selected?.profession}><option>Bác sĩ</option><option>Điều dưỡng</option></select></label>
      <label className="form-field">Khoa<select name="departmentId" required defaultValue={selected?.departmentId}>
        {state.departments.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
      </select></label>
      <label><input name="active" type="checkbox" defaultChecked={selected?.active ?? true}/> Đang công tác</label>
      <button className="btn-primary" disabled={saving||!state.departments.length}>Lưu hồ sơ</button>
      {selected && <button type="button" className="btn-outline" disabled={saving} onClick={() => setSelected(null)}>Hủy</button>}
    </form>
  </Panel>;
}
