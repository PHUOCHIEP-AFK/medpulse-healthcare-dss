"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Activity, ArrowRight, BedDouble, Boxes, Eye, EyeOff, LockKeyhole, SlidersHorizontal, UserRound, UsersRound } from "lucide-react";
import access from "../lib/access.json";
import { MedPulseLogo } from "./medpulse-logo";

export type Role = keyof typeof access;
export type Account = { username: string; role: Role; enabled?: boolean };

const roleSummary: Record<Role, string> = {
  executive: "Xem đủ bảy nhóm nghiệp vụ toàn viện. Cấu hình tham số, quản lý tài khoản và duyệt đề xuất mua.",
  department: "Xem tổng quan, thiết bị, báo cáo và dự báo. Nhập số lượt tiếp nhận và cập nhật tình trạng giường.",
  nursing: "Quản lý hồ sơ nhân sự, phân công ca trực và xem cảnh báo thiếu nhân lực.",
  pharmacy: "Theo dõi tồn kho, cập nhật định mức, nhập xuất kho, lập đề xuất mua và xác nhận nhận hàng đã duyệt.",
  equipment: "Theo dõi thiết bị, cập nhật tình trạng và mức sử dụng, lập lịch bảo trì.",
};

const authFeatures = [
  { icon: BedDouble, title: "Điều phối giường bệnh", detail: "Theo dõi công suất và phát hiện khoa có nguy cơ quá tải." },
  { icon: UsersRound, title: "Nhân sự và ca trực", detail: "Đối chiếu nhân lực đã bố trí với nhu cầu tiếp nhận dự kiến." },
  { icon: Boxes, title: "Kho thuốc và vật tư", detail: "Theo dõi số ngày đủ dùng và lập đề xuất bổ sung." },
  { icon: SlidersHorizontal, title: "Mô phỏng What-if", detail: "So sánh tác động lên giường, nhân lực và vật tư." },
];

function PasswordField({ name, label, registering }: { name: string; label: string; registering: boolean }) {
  const [visible, setVisible] = useState(false);
  return <div className="med-auth-field">
    <label htmlFor={`auth-${name}`}>{label}</label>
    <div className="med-auth-input">
      <LockKeyhole size={17} aria-hidden="true" />
      <input id={`auth-${name}`} name={name} type={visible ? "text" : "password"}
        autoComplete={registering ? "new-password" : "current-password"}
        placeholder={name === "confirmation" ? "Nhập lại mật khẩu" : "Nhập mật khẩu"}
        minLength={registering ? 12 : undefined} maxLength={128} required />
      <button type="button" className="med-auth-eye" onClick={() => setVisible(value => !value)}
        aria-label={`${visible ? "Ẩn" : "Hiển thị"} ${label.toLowerCase()}`} aria-controls={`auth-${name}`}>
        {visible ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
      </button>
    </div>
  </div>;
}

async function request<T>(route: string, payload?: object): Promise<T> {
  const response = await fetch("/api/sql/" + route, payload ? {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  } : { cache: "no-store" });
  if (response.status === 404 && route === "login") {
    throw new Error("API hiện tại chưa có chức năng đăng nhập. Hãy khởi động lại backend.");
  }
  const body = await response.json() as T & { error?: string };
  if (!response.ok) throw new Error(body.error ?? "Yêu cầu thất bại.");
  return body;
}

export function SignIn({ onLogin, expectedRole }: { onLogin: (account: Account) => void; expectedRole?:Role }) {
  const [pending, setPending] = useState(false);
  const [loginRole, setLoginRole] = useState<Role | "">(expectedRole??"");
  const [error, setError] = useState("");
  const [registering, setRegistering] = useState(false);
  const [message, setMessage] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");
    setMessage("");
    const form = event.currentTarget;
    const { username, password, confirmation } = Object.fromEntries(new FormData(form));
    try {
      if (registering) {
        if (password !== confirmation) throw new Error("Mật khẩu xác nhận chưa trùng khớp.");
        await request("register", { username, password });
        form.reset();
        setRegistering(false);
        setMessage("Đăng ký thành công. Tài khoản đang chờ Ban điều hành cấp quyền.");
      } else onLogin(await request<Account>("login", { username, password, expectedRole:loginRole||undefined }));
    }
    catch (error) { setError((error as Error).message); }
    finally { setPending(false); }
  }
  function changeMode(register: boolean) {
    if (register === registering) return;
    setRegistering(register);
    setError("");
    setMessage("");
  }
  return <main className="med-auth">
    <section className="med-auth-overview" aria-labelledby="med-auth-overview-title">
      <header className="med-auth-brand">
        <img src="/medpulse-mark.svg" alt="" width={48} height={48} />
        <div><strong>MedPulse</strong><span>Healthcare DSS</span></div>
      </header>
      <div className="med-auth-intro">
        <Activity size={25} aria-hidden="true" />
        <h2 id="med-auth-overview-title">Điều phối Tải bệnh viện &amp; Vật tư Y tế</h2>
        <p>Theo dõi vận hành và đánh giá phương án trước khi điều phối giường, nhân lực và vật tư.</p>
        <ul className="med-auth-features">
          {authFeatures.map(({ icon: Icon, title, detail }) => <li key={title}>
            <Icon size={20} aria-hidden="true" /><strong>{title}</strong><p>{detail}</p>
          </li>)}
        </ul>
      </div>
      <footer>Trường Đại học Duy Tân · Nhóm 4</footer>
    </section>
    <section className="med-auth-panel" aria-labelledby="med-auth-title">
      <div className="med-auth-content">
        <header className="med-auth-heading">
          <MedPulseLogo />
          <h1 id="med-auth-title">MedPulse</h1>
          <p>Healthcare DSS</p>
        </header>
        <div className="med-auth-switch" role="group" aria-label="Chọn thao tác tài khoản">
          <button type="button" aria-pressed={!registering} disabled={pending} onClick={() => changeMode(false)}>Đăng nhập</button>
          <button type="button" aria-pressed={registering} disabled={pending} onClick={() => changeMode(true)}>Đăng ký tài khoản</button>
        </div>
        <form className="med-auth-form" key={String(registering)} onSubmit={submit} aria-busy={pending}>
          {!registering&&expectedRole&&<label className="form-field">Vai trò cần đăng nhập<select value={loginRole} onChange={event=>setLoginRole(event.target.value as Role|"")}><option value="">Theo quyền tài khoản</option>{Object.entries(access).map(([key,value])=><option value={key} key={key}>{value.label}</option>)}</select></label>}
          <div className="med-auth-field">
            <label htmlFor="auth-username">Tên đăng nhập</label>
            <div className="med-auth-input">
              <UserRound size={17} aria-hidden="true" />
              <input id="auth-username" name="username" autoComplete="username" autoCapitalize="none"
                spellCheck={false} placeholder="Nhập tên đăng nhập" required maxLength={50}
                minLength={registering ? 3 : undefined} />
            </div>
          </div>
          <PasswordField name="password" label="Mật khẩu" registering={registering} />
          {registering && <>
            <PasswordField name="confirmation" label="Nhập lại mật khẩu" registering />
            <p className="med-auth-note">Mật khẩu từ 12 ký tự. Ban điều hành cấp quyền sau khi bạn đăng ký.</p>
          </>}
          {error && <p className="med-auth-alert" role="alert">{error}</p>}
          {message && <p className="med-auth-success" role="status">{message}</p>}
          <button className="med-auth-submit" disabled={pending}>
            {pending ? "Đang xử lý…" : registering ? "Tạo tài khoản" : "Đăng nhập hệ thống"}
            <ArrowRight size={17} aria-hidden="true" />
          </button>
        </form>
      </div>
    </section>
  </main>;
}

export function AccountsPage({ username, onSessionEnded }: { username: string; onSessionEnded: () => void }) {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [selected, setSelected] = useState<Account | null>(null);
  const [role, setRole] = useState<Role>("department");
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  useEffect(() => {
    request<Account[]>("accounts").then(setAccounts).catch(error => setMessage(error.message));
  }, []);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setPending(true);
    setMessage("");
    try {
      const fields=new FormData(form);
      await request("accounts", { ...Object.fromEntries(fields), create: !selected });
      if (selected?.username === username && fields.get("password")) {
        onSessionEnded();
        return;
      }
      form.reset();
      setSelected(null);
      setRole("department");
      setAccounts(await request<Account[]>("accounts"));
      setMessage("Đã lưu tài khoản.");
    } catch (error) { setMessage((error as Error).message); }
    finally { setPending(false); }
  }
  return <section className="decision-center">
    <div className="table-scroll"><table className="data-table">
      <thead><tr><th>Tên đăng nhập</th><th>Vai trò</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>
      <tbody>{accounts.map(account => <tr key={account.username}>
        <td>{account.username}</td><td>{account.enabled === false ? "Chưa cấp" : access[account.role].label}</td>
        <td>{account.enabled === false ? "Chờ cấp quyền" : "Đang hoạt động"}</td>
        <td><button className="small-action" disabled={pending} onClick={() => {
          setSelected(account);
          setRole(account.role);
        }}>{account.enabled === false ? "Cấp quyền" : "Chỉnh sửa"}</button></td>
      </tr>)}</tbody>
    </table></div>
    <form className="dialog-body" key={selected?.username ?? "create"} onSubmit={save}>
      <h2>{selected?.enabled === false ? "Cấp quyền tài khoản" : selected ? "Chỉnh sửa tài khoản" : "Tạo tài khoản"}</h2>
      <label className="form-field">Tên đăng nhập<input name="username" required readOnly={!!selected} defaultValue={selected?.username} pattern="[a-z0-9._\-]{3,50}"/></label>
      <label className="form-field">Vai trò<select name="role" value={role} aria-describedby="account-role-summary" onChange={event => setRole(event.currentTarget.value as Role)}>
        {Object.entries(access).map(([role, { label }]) => <option key={role} value={role}>{label}</option>)}
      </select></label>
      <p className="field-hint" id="account-role-summary" aria-live="polite">{roleSummary[role]}</p>
      <label className="form-field">{selected ? "Mật khẩu mới (nếu đổi)" : "Mật khẩu"}<input name="password" type="password" autoComplete="new-password" minLength={12} maxLength={128} required={!selected}/></label>
      <button className="btn-primary" disabled={pending}>Lưu tài khoản</button>
      {selected && <button type="button" className="btn-outline" disabled={pending} onClick={() => {
        setSelected(null);
        setRole("department");
      }}>Hủy</button>}
    </form>
    {message && <p role="status">{message}</p>}
  </section>;
}
