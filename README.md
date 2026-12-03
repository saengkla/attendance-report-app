# ระบบรายงานผลลงเวลาเจ้าหน้าที่ (Attendance Report System)

Web Application สำหรับองค์กร/โรงพยาบาล ออกรายงานผลลงเวลาจากการสแกนลายนิ้วมือ
ใช้ข้อมูลจากตาราง `p_psn`, `psn_dprtm`, `psn_checkinout` และ Login ด้วยบัญชี HOSxP + Google Authenticator (TOTP)

## Stack
- **Backend**: Node.js 20 + Express + mysql2
- **Frontend**: HTML5 + Tailwind CSS (CDN) + Alpine.js + Chart.js + SweetAlert2
- **Database**: MySQL/MariaDB (3 ชุด: hi, hosxp_xedb, attendance_app)
- **Security**: JWT, TOTP 2FA, Helmet, CORS, Rate Limit, Parameterized Query, AES-256-GCM

## เริ่มต้นใช้งาน

### 1. เตรียม Environment
```bash
cp backend/.env.example backend/.env
# แก้ค่า JWT_SECRET, ENCRYPTION_KEY (ต้องเป็น hex 64 ตัว), DB credentials
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"  # ใช้สำหรับ ENCRYPTION_KEY