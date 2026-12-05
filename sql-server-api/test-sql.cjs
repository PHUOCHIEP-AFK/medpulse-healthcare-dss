
const sql = require("mssql");

const config = require("./config.cjs");

async function testConnection() {
  try {
    const pool = await sql.connect(config);

    console.log("✅ Kết nối SQL Server thành công!");

    const result = await pool.request().query(`
      SELECT TOP 5 id, name, beds, occupied
      FROM dbo.departments
    `);

    console.table(result.recordset);
  } catch (error) {
    console.error("❌ Lỗi kết nối:", error.message);
    process.exitCode = 1;
  } finally {
    await sql.close();
  }
}

testConnection();
