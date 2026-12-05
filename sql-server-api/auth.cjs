const { promisify } = require("node:util");
const { randomBytes, scrypt, timingSafeEqual } = require("node:crypto");
const access = require("../lib/access.json");
const derive = promisify(scrypt);
const cookie = "medpulse_session";
const ttl = 8 * 60 * 60 * 1000;

async function passwordHash(password, salt = randomBytes(16).toString("hex")) {
  const hash = await derive(password, salt, 64);
  return salt + ":" + hash.toString("hex");
}

function installAuth(app, sql, config, fail, sendError) {
  const sessions = new Map();
  const wrap = (handler) => async (request, response) => {
    try { await handler(request, response); }
    catch (error) { sendError(response, error); }
  };
  const db = async () => (await sql.connect(config)).request();
  const token = (request) => /(?:^|;\s*)medpulse_session=([a-f0-9]{64})(?:;|$)/.exec(request.headers.cookie || "")?.[1];
  const cookieOptions = { httpOnly: true, sameSite: "strict", path: "/" };
  const requireUser = (request, response, next) => {
    const id = token(request);
    const session = sessions.get(id);
    if (!session || session.expires <= Date.now()) {
      sessions.delete(id);
      return response.status(401).json({ error: "Vui lòng đăng nhập." });
    }
    request.user = session.user;
    next();
  };
  const requireExecutive = (request, response, next) => {
    if (request.user.role !== "executive") return response.status(403).json({ error: "Bạn không có quyền quản lý tài khoản." });
    next();
  };
  const validate = ({ username, password, role }, passwordRequired, minimum = 12) => {
    if (typeof username !== "string" || !/^[a-z0-9._-]{3,50}$/.test(username) ||
        !Object.hasOwn(access, role) ||
        ((passwordRequired || password !== undefined && password !== "") &&
          (typeof password !== "string" || password.length < minimum || password.length > 128))) {
      fail(`Tên đăng nhập cần 3–50 ký tự a-z, 0-9, dấu chấm, gạch dưới hoặc gạch ngang. Mật khẩu cần ${minimum}–128 ký tự.`);
    }
  };

  app.post("/api/login", wrap(async (request, response) => {
    const { username, password, expectedRole } = request.body || {};
    if (typeof username !== "string" || username.length > 50 || typeof password !== "string" || password.length > 128)
      fail("Tên đăng nhập hoặc mật khẩu không đúng.", 401);
    const result = await (await db()).input("username", sql.VarChar(50), username.trim().toLowerCase())
      .query("SELECT username, role, password_hash, enabled FROM dbo.medpulse_accounts WHERE username=@username");
    const account = result.recordset[0];
    const saved = account?.password_hash;
    const stored = typeof saved === "string" && /^[0-9a-f]{32}:[0-9a-f]{128}$/.test(saved) ? saved : null;
    const candidate = await passwordHash(password, stored?.split(":")[0] ?? "missing-account");
    if (!stored || !timingSafeEqual(Buffer.from(candidate), Buffer.from(stored)))
      fail("Tên đăng nhập hoặc mật khẩu không đúng.", 401);
    if (!account.enabled) fail("Tài khoản đang chờ Ban điều hành cấp quyền.", 403);
    if (expectedRole && account.role !== expectedRole) fail("Tài khoản không được cấp vai trò đã chọn.", 403);
    for (const [id, session] of sessions) {
      if (session.expires <= Date.now() || id === token(request)) sessions.delete(id);
    }
    const user = { username: account.username, role: account.role };
    const id = randomBytes(32).toString("hex");
    sessions.set(id, { user, expires: Date.now() + ttl });
    response.cookie(cookie, id, { ...cookieOptions, maxAge: ttl }).json(user);
  }));
  app.post("/api/register", wrap(async (request, response) => {
    const { password } = request.body || {};
    const username = typeof request.body?.username === "string" ? request.body.username.trim().toLowerCase() : "";
    validate({ username, password, role: "department" }, true);
    if (username === "admin") fail("Tên đăng nhập này đã được dành cho quản trị.", 409);
    try {
      await (await db()).input("username", sql.VarChar(50), username)
        .input("hash", sql.VarChar(161), await passwordHash(password))
        .query("INSERT INTO dbo.medpulse_accounts(username,role,password_hash,enabled) VALUES (@username,'department',@hash,0)");
    } catch (error) {
      if ([2601,2627].includes(error.number)) fail("Tên đăng nhập đã tồn tại.",409);
      throw error;
    }
    response.status(201).json({ ok: true });
  }));
  app.get("/api/session", requireUser, (request, response) => response.json(request.user));
  app.post("/api/logout", (request, response) => {
    sessions.delete(token(request));
    response.clearCookie(cookie, cookieOptions).json({ ok: true });
  });
  app.get("/api/accounts", requireUser, requireExecutive, wrap(async (_request, response) => {
    const result = await (await db()).query("SELECT username, role, enabled FROM dbo.medpulse_accounts ORDER BY enabled, username");
    response.json(result.recordset);
  }));
  app.post("/api/accounts", requireUser, requireExecutive, wrap(async (request, response) => {
    const { username, password, role, create } = request.body || {};
    validate({ username, password, role }, create === true);
    if (username === request.user.username && role !== "executive") fail("Bạn cần giữ quyền Ban điều hành cho tài khoản đang đăng nhập.");
    try {
      const result = await (await db()).input("username", sql.VarChar(50), username)
        .input("role", sql.VarChar(20), role)
        .input("hash", sql.VarChar(161), password ? await passwordHash(password) : null)
        .query(create === true
          ? "INSERT INTO dbo.medpulse_accounts (username, role, password_hash) VALUES (@username, @role, @hash)"
          : "UPDATE dbo.medpulse_accounts SET role=@role, password_hash=COALESCE(@hash,password_hash), enabled=1 WHERE username=@username");
      if (!result.rowsAffected[0]) fail("Không tìm thấy tài khoản.", 404);
    } catch (error) {
      if ([2601, 2627].includes(error.number)) fail("Tên đăng nhập đã tồn tại.", 409);
      throw error;
    }
    for (const [id, session] of sessions) {
      if (session.user.username === username && (password || session.user.role !== role)) sessions.delete(id);
    }
    response.json({ ok: true });
  }));

  async function initialize(pool) {
    await pool.request().query(`IF OBJECT_ID('dbo.medpulse_accounts', 'U') IS NULL
      CREATE TABLE dbo.medpulse_accounts (
        username varchar(50) NOT NULL PRIMARY KEY,
        role varchar(20) NOT NULL CHECK (role IN ('executive','department','nursing','pharmacy','equipment')),
        password_hash varchar(161) NOT NULL
      );
      IF COL_LENGTH('dbo.medpulse_accounts','enabled') IS NULL
        ALTER TABLE dbo.medpulse_accounts ADD enabled bit NOT NULL CONSTRAINT DF_medpulse_accounts_enabled DEFAULT (1) WITH VALUES;`);
    const first = await pool.request().query("SELECT TOP (1) username FROM dbo.medpulse_accounts WHERE role='executive' AND enabled=1");
    if (first.recordset.length) return;
    const username = process.env.MEDPULSE_ADMIN_USER || "admin";
    const password = process.env.MEDPULSE_ADMIN_PASSWORD;
    if (!password) fail("Hãy đặt MEDPULSE_ADMIN_PASSWORD trong sql-server-api/.env để tạo tài khoản Ban điều hành.");
    validate({ username, password, role: "executive" }, true, 8);
    await pool.request().input("username", sql.VarChar(50), username)
      .input("hash", sql.VarChar(161), await passwordHash(password))
      .query("INSERT INTO dbo.medpulse_accounts (username, role, password_hash) VALUES (@username, 'executive', @hash)");
  }

  return { requireUser, initialize };
}

module.exports = { installAuth, passwordHash };
