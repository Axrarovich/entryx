-- EntryX MySQL sxemasi
-- Ishga tushirish: mysql -u root -proot < lib/backend/schema.sql
-- (yoki MySQL Workbench / boshqa vositada shu skriptni bajaring)

CREATE DATABASE IF NOT EXISTS entryx CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE entryx;

-- 1. Boshliqlar (Managers)
CREATE TABLE IF NOT EXISTS managers (
    id VARCHAR(64) PRIMARY KEY,
    name VARCHAR(120),
    login VARCHAR(64) UNIQUE NOT NULL,
    password VARCHAR(120) NOT NULL,
    role VARCHAR(20) DEFAULT 'manager'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 2. Ish joylari (Workplaces) — boshliq belgilaydigan markaz + radius
CREATE TABLE IF NOT EXISTS workplaces (
    id VARCHAR(64) PRIMARY KEY,
    name VARCHAR(120) NOT NULL,
    lat DOUBLE NOT NULL,
    lng DOUBLE NOT NULL,
    radius INT NOT NULL,              -- metrda
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 3. Lavozimlar (Positions)
CREATE TABLE IF NOT EXISTS positions (
    id VARCHAR(64) PRIMARY KEY,
    name VARCHAR(120) NOT NULL,
    day_rate BIGINT NOT NULL DEFAULT 0,   -- kunlik ish haqi (so'm)
    start_time VARCHAR(5) NOT NULL,       -- "08:00"
    end_time VARCHAR(5) NOT NULL          -- "17:00"
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 4. Xodimlar (Employees)
CREATE TABLE IF NOT EXISTS employees (
    id VARCHAR(64) PRIMARY KEY,
    position_id VARCHAR(64),
    workplace_id VARCHAR(64),
    first_name VARCHAR(80) NOT NULL,
    last_name VARCHAR(80),
    phone1 VARCHAR(20) NOT NULL,
    phone2 VARCHAR(20),
    login VARCHAR(64) UNIQUE NOT NULL,
    password VARCHAR(120) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'active',   -- 'active' | 'inactive'
    custom_start_time VARCHAR(5),
    custom_end_time VARCHAR(5),
    photo LONGTEXT,                       -- rasm data URL (base64)
    face_descriptor TEXT NULL,            -- yuz embedding keshi (JSON massiv)
    face_photo_hash VARCHAR(64) NULL,     -- qaysi rasm uchun hisoblangani (sha256)
    inactive_from DATE NULL,
    FOREIGN KEY (position_id) REFERENCES positions(id) ON DELETE SET NULL,
    FOREIGN KEY (workplace_id) REFERENCES workplaces(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 5. Faol emas davrlar
CREATE TABLE IF NOT EXISTS employee_inactive_periods (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    employee_id VARCHAR(64),
    from_date DATE NOT NULL,
    to_date DATE NOT NULL,
    FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 6. Davomat loglari (har bir keldi/ketdi hodisasi — GPS bilan)
CREATE TABLE IF NOT EXISTS attendance_logs (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    employee_id VARCHAR(64) NOT NULL,
    work_date DATE NOT NULL,              -- "2026-07-01"
    type VARCHAR(3) NOT NULL,             -- 'in' | 'out'
    time VARCHAR(5) NOT NULL,             -- "08:15"
    lat DOUBLE NULL,                      -- keldi GPS lokatsiya
    lng DOUBLE NULL,
    source VARCHAR(10) NOT NULL DEFAULT 'mobile',  -- 'mobile' | 'admin' (boshliq maket telefondan)
    checked_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
    INDEX (employee_id, work_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 7. Jonli (real-time) joylashuv — xodim ishda bo'lganda telefon fonidan
--    yuboradigan oxirgi GPS. Backend ishga tushganda AVTOMATIK yaratiladi,
--    shuning uchun bu blok ixtiyoriy (qo'lda ishlatish shart emas).
CREATE TABLE IF NOT EXISTS employee_live_location (
    employee_id VARCHAR(64) PRIMARY KEY,
    lat DOUBLE,
    lng DOUBLE,
    inside TINYINT DEFAULT 1,             -- 1 = radius ichida, 0 = tashqarida
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_live_emp FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 8. FaceID bildirishnomalari — yuz 3 marta tasdiqlanmaganda mobil yuboradigan so'rov.
--    Boshliq webda qabul qilsa attendance_logs ga yoziladi, rad etsa yozilmaydi.
--    'geo' turi — xodim ish payti hudud radiusidan chiqib ketganda serverning
--    o'zi yaratadigan ogohlantirish (ikkala qarorda ham faqat yopiladi).
--    'net' turi — xodim "Keldi" holatida, lekin telefonidan GPS kelmay qolganda
--    (internet/GPS o'chirilgan) server yaratadigan ogohlantirish.
--    Backend ishga tushganda AVTOMATIK yaratiladi (qo'lda ishlatish shart emas).
CREATE TABLE IF NOT EXISTS face_requests (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    employee_id VARCHAR(64) NOT NULL,
    type VARCHAR(3) NOT NULL,             -- 'in' | 'out' | 'geo' | 'net'
    work_date DATE NOT NULL,
    time VARCHAR(5) NOT NULL,             -- so'rov yuborilgan payt "08:15"
    lat DOUBLE NULL,
    lng DOUBLE NULL,
    photo LONGTEXT,                       -- urinish rasmi (data URL, audit uchun)
    status VARCHAR(10) NOT NULL DEFAULT 'pending',  -- 'pending' | 'approved' | 'rejected'
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    decided_at TIMESTAMP NULL,
    FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
    INDEX (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Yuz descriptor keshi (backend avtomatik qo'shadi; eski baza uchun qo'lda kerak bo'lsa):
-- ALTER TABLE employees ADD COLUMN face_descriptor TEXT NULL;
-- ALTER TABLE employees ADD COLUMN face_photo_hash VARCHAR(64) NULL;

-- Boshlang'ich ma'lumot
INSERT IGNORE INTO managers (id, name, login, password, role)
VALUES ('manager-1', 'Boshliq', 'boshliq', 'entryx2026', 'manager');
INSERT IGNORE INTO positions (id, name, day_rate, start_time, end_time)
VALUES ('pos-manager', 'Ish boshqaruvchi', 200000, '08:00', '17:00');
INSERT IGNORE INTO workplaces (id, name, lat, lng, radius)
VALUES ('wp-1', 'Asosiy bino', 41.2825, 69.1392, 100);
