// Shared by the API and the connection diagnostic; secrets stay in .env.
if (!process.env.DB_PASSWORD) {
  throw new Error("Thiếu DB_PASSWORD. Hãy cấu hình sql-server-api/.env theo .env.example.");
}
const config = {
  server: process.env.DB_SERVER || "localhost",
  database: process.env.DB_DATABASE || "MedPulseHealthcareDSS",
  user: process.env.DB_USER || "sa",
  password: process.env.DB_PASSWORD,
  connectionTimeout: 15000,
  requestTimeout: 15000,
  options: {
    encrypt: process.env.DB_ENCRYPT !== "false",
    trustServerCertificate: process.env.DB_TRUST_SERVER_CERTIFICATE !== "false",
    ...(process.env.DB_INSTANCE ? { instanceName: process.env.DB_INSTANCE } : {}),
  },
  pool: { max: 10, min: 0, idleTimeoutMillis: 30000 },
};
if (process.env.DB_PORT) {
  const port = Number(process.env.DB_PORT);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("DB_PORT phải từ 1 đến 65535.");
  if (process.env.DB_INSTANCE) throw new Error("Chỉ cấu hình DB_PORT hoặc DB_INSTANCE.");
  config.port = port;
}
module.exports = config;
