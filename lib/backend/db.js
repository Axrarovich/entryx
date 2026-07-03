const fs = require("fs");
const path = require("path");
const mysql = require("mysql2/promise");

function loadConfig() {
  const configPath = path.join(__dirname, "config.json");
  const raw = JSON.parse(fs.readFileSync(configPath, "utf8"));
  const db = raw.db || {};

  return {
    host: process.env.DB_HOST || db.host || "localhost",
    user: process.env.DB_USER || db.user || "root",
    password: process.env.DB_PASSWORD || db.password || "root",
    database: process.env.DB_NAME || db.database || "entryx",
  };
}

const pool = mysql.createPool({
  ...loadConfig(),
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  charset: "utf8mb4",
});

// Jonli (real-time) joylashuv jadvali — xodim ishda bo'lganda telefon fonida
// yuborib turadigan oxirgi GPS koordinatasi. Foydalanuvchi MySQL'ga qo'l
// urmasligi uchun ishga tushganda avtomatik yaratiladi.
async function ensureSchema() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS employee_live_location (
      employee_id VARCHAR(64) PRIMARY KEY,
      lat DOUBLE,
      lng DOUBLE,
      inside TINYINT DEFAULT 1,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      CONSTRAINT fk_live_emp FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  // FaceID bildirishnomalari — yuz 3 marta tasdiqlanmaganda mobil yuboradigan so'rov.
  // Boshliq webda qabul qilsa attendance_logs ga yoziladi, rad etsa yozilmaydi.
  await pool.query(`
    CREATE TABLE IF NOT EXISTS face_requests (
      id BIGINT AUTO_INCREMENT PRIMARY KEY,
      employee_id VARCHAR(64) NOT NULL,
      type VARCHAR(3) NOT NULL,
      work_date DATE NOT NULL,
      time VARCHAR(5) NOT NULL,
      lat DOUBLE NULL,
      lng DOUBLE NULL,
      photo LONGTEXT,
      status VARCHAR(10) NOT NULL DEFAULT 'pending',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      decided_at TIMESTAMP NULL,
      CONSTRAINT fk_facereq_emp FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
      INDEX (status)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  // Yuz descriptor keshi — profil rasmidan bir marta hisoblanadi, rasm
  // o'zgarsa (hash mos kelmasa) qayta hisoblanadi.
  await ensureColumn("employees", "face_descriptor", "TEXT NULL");
  await ensureColumn("employees", "face_photo_hash", "VARCHAR(64) NULL");

  // Davomat manbai (audit): 'mobile' — xodim telefoni, 'admin' — boshliq
  // webdagi maket telefondan xodim nomidan belgilagan.
  await ensureColumn("attendance_logs", "source", "VARCHAR(10) NOT NULL DEFAULT 'mobile'");
}

// Ustun mavjud bo'lmasa qo'shadi (eski bazalarni buzmasdan migratsiya)
async function ensureColumn(table, column, definition) {
  const [rows] = await pool.query(
    `SELECT COUNT(*) AS cnt FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [table, column]
  );
  if (!rows[0].cnt) {
    await pool.query(`ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${definition}`);
  }
}

ensureSchema().catch((error) => console.warn("EntryX schema ensure:", error.message));

module.exports = { pool };
