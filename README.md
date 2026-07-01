# Internal Workflow & Approval System

ตัวอย่าง backend สำหรับระบบจัดการและอนุมัติเอกสารภายในองค์กร ใช้ `Node.js + Express + TypeScript + Prisma + PostgreSQL`

## Data Architecture

ระบบแบ่งข้อมูลหลักเป็น 4 ส่วน:

- `User`: ผู้ใช้งานและบทบาท `REQUESTER`, `APPROVER`, `ADMIN`
- `Document`: เอกสารหลัก มีสถานะ workflow ปัจจุบัน
- `ApprovalStep`: ลำดับผู้อนุมัติของเอกสารแต่ละฉบับ รองรับ multi-stage approval
- `AuditLog`: ประวัติการเปลี่ยนสถานะและการกระทำสำคัญ เพื่อรองรับ compliance

ทุก table มี `createdAt`, `updatedAt`, `updatedBy` ตามข้อกำหนด audit field

## State Machine

สถานะเอกสาร:

```text
DRAFT -> PENDING -> APPROVED
                 -> REJECTED
DRAFT -> CANCELED
PENDING -> CANCELED
```

กติกาการ approve/reject:

- เอกสารที่ review ได้ต้องเป็น `PENDING`
- ผู้ review ต้องเป็น `APPROVER` หรือ `ADMIN`
- `APPROVER` ต้องตรงกับ approval step ปัจจุบันเท่านั้น
- ถ้า approve แล้วยังมี step ถัดไป เอกสารยังเป็น `PENDING`
- ถ้า approve step สุดท้าย เอกสารเป็น `APPROVED`
- ถ้า reject ที่ step ใด ๆ เอกสารเป็น `REJECTED`
- ทุก action ต้องบันทึก `AuditLog` ใน transaction เดียวกัน

## Run

```bash
npm install
cp .env.example .env
docker compose up -d
npm run prisma:generate
npm run prisma:migrate
npm run prisma:seed
npm run dev
```

## Demo Users

ใช้ header `x-user-id` ชั่วคราวสำหรับ local development:

```text
Requester: 11111111-1111-4111-8111-111111111111
Approver L1: 22222222-2222-4222-8222-222222222222
Approver L2: 33333333-3333-4333-8333-333333333333
Admin: 44444444-4444-4444-8444-444444444444
```

## Web MVP สำหรับทดลองในองค์กร

เมื่อฐานข้อมูลพร้อมและรัน server แล้ว เปิดเว็บ:

```text
http://localhost:3000/
```

สิ่งที่ทำได้ในหน้าเว็บรอบ MVP:

- Login ด้วย email/password และเก็บ session ใน `httpOnly` cookie
- ระบบแสดง Dashboard ตาม role หลัง login เป็น `Requester`, `Approver`, หรือ `Admin`
- `Requester` สร้าง Draft และเลือกลำดับผู้อนุมัติหลายขั้น
- `Requester` แก้ Draft, ยกเลิกเอกสาร และแนบไฟล์ PDF/รูปภาพได้ขณะยังเป็น Draft
- `Requester` ส่ง Draft เข้าอนุมัติ
- `Approver` เห็นเอกสารที่ตนเกี่ยวข้อง และอนุมัติ/ปฏิเสธได้เมื่อถึงคิวของตน
- `Admin` เห็นเอกสารทั้งหมด อนุมัติแทนได้ และดู users/workflow/audit panels
- เปิดรายละเอียดเอกสารเพื่อดู approval steps และ audit log
- ใช้งานบนมือถือได้แบบ responsive และติดตั้งเป็น PWA ได้จาก browser ที่รองรับ

ลำดับทดลองที่แนะนำ:

```text
1. เลือก Requester
2. สร้าง Draft โดยเลือก Approver Level 1 และ Approver Level 2
3. กดส่งอนุมัติ
4. สลับเป็น Approver Level 1 แล้วกดอนุมัติ
5. สลับเป็น Approver Level 2 แล้วกดอนุมัติ
6. เปิดรายละเอียดเอกสารเพื่อตรวจ Audit Log
```

Demo login:

```text
requester@example.com / Demo@12345
approver.level1@example.com / Demo@12345
approver.level2@example.com / Demo@12345
admin@example.com / Demo@12345
```

## Workflow API

สร้าง draft พร้อมลำดับผู้อนุมัติ:

```http
POST /api/documents
x-user-id: 11111111-1111-4111-8111-111111111111
content-type: application/json

{
  "title": "ขออนุมัติจัดซื้ออุปกรณ์",
  "content": "รายละเอียดคำขอและเหตุผลทางธุรกิจ",
  "approverIds": [
    "22222222-2222-4222-8222-222222222222",
    "33333333-3333-4333-8333-333333333333"
  ]
}
```

ส่ง draft เข้าระบบอนุมัติ:

```http
POST /api/documents/{documentId}/submit
x-user-id: 11111111-1111-4111-8111-111111111111
```

อนุมัติหรือปฏิเสธ:

```http
PATCH /api/documents/{documentId}/review
x-user-id: {userId}
content-type: application/json

{
  "action": "APPROVE",
  "comment": "ผ่านการตรวจสอบแล้ว"
}
```

หรือ reject:

```json
{
  "action": "REJECT",
  "comment": "ข้อมูลไม่ครบ กรุณาแนบเอกสารเพิ่มเติม"
}
```

## Security Notes

- Prisma ใช้ parameterized queries จึงช่วยลดความเสี่ยง SQL Injection
- ใช้ `helmet` เพิ่ม security headers และ Content Security Policy
- API response ตั้งค่า `no-store` เพื่อไม่ cache ข้อมูล workflow
- มี request id และ rate limit สำหรับ MVP/local deployment
- Login ใช้ `httpOnly` JWT cookie
- Upload จำกัดชนิดไฟล์ `PDF, PNG, JPEG, WEBP` และจำกัดขนาดผ่าน `MAX_UPLOAD_BYTES`
- Notification ใช้ email queue และจะส่งผ่าน SMTP เมื่อกำหนดค่า `SMTP_HOST` กับ `EMAIL_FROM`
- Validate input ด้วย `zod`
- ทุกการเปลี่ยนสถานะทำใน database transaction
- Production ควรเปลี่ยน `x-user-id` เป็น JWT/OIDC session และบังคับ HTTPS เท่านั้น
- Web MVP ใช้ `localStorage` เก็บ user demo เฉพาะการทดลอง ไม่ใช่ authentication จริง
- ถ้ามีการโหลดเอกสารจำนวนมาก ให้ใช้ pagination และ index ตาม field ที่ query บ่อย เช่น `status`, `requesterId`, `approverId`
- รายละเอียด security baseline อยู่ใน `SECURITY.md`

## Roadmap ก่อนใช้งาน Production

- เปลี่ยน dev login เป็น Microsoft Entra ID, OIDC หรือ session auth ที่องค์กรใช้จริง
- เพิ่ม workflow template ตามแผนก/ประเภทเอกสาร/วงเงิน
- เพิ่ม file upload พร้อมจำกัดชนิดไฟล์ ขนาดไฟล์ และ malware scanning
- เพิ่ม notification ผ่าน email หรือ Microsoft Teams
- เพิ่ม pagination, search, export และ retention policy สำหรับ audit log
- แยก environment production พร้อม HTTPS, backup, monitoring และ least-privilege database user
