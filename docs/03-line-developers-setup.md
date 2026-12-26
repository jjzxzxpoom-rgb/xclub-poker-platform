# คู่มือการตั้งค่า LINE OA & LINE Developers Console

ขั้นตอนการนำทุกไฟล์ในโปรเจกต์นี้ขึ้นใช้งานจริง ตั้งแต่สร้างบัญชี LINE OA จนถึงเปิดใช้งาน Webhook และ Rich Menu

---

## ส่วนที่ 1: สร้างและตั้งค่า LINE Official Account (พื้นฐาน)

1. เข้าไปที่ [LINE Official Account Manager](https://manager.line.biz/) แล้วสร้างบัญชีใหม่ชื่อ **`VIP TABLE - PRO`**
2. ตั้งค่าโปรไฟล์ (Settings > Account settings):
   - อัปโหลดรูปโปรไฟล์โลโก้ VIP TABLE - PRO
   - Status message: `บริการดูแลสมาชิก & เติม-ถอนชิป 24 ชม. | รวดเร็ว ปลอดภัย`
3. ตั้งค่าโหมดตอบกลับ (Response settings):
   - หากใช้ **แอดมินตอบเอง 100%**: เลือก **Chat** แล้วนำข้อความใน `docs/01-line-oa-copywriting.md` ไปใส่ใน Greeting Message, Auto-response และ Saved Replies
   - หากใช้ **Webhook Bot ควบคู่กับแอดมิน**:
     - เปิด **Webhooks: Enabled**
     - เปิด **Chat** (เพื่อให้แอดมินยังเข้าไปตอบในหน้าแชทได้ปกติ)
     - ปิด **Auto-response messages** (เพื่อไม่ให้ข้อความตอบชนกับบอทใน Webhook)

---

## ส่วนที่ 2: อัปโหลด Rich Menu (`rich-menu/rich-menu.png`)

1. ไปที่ **LINE Official Account Manager > Rich menus > Create new**
2. ตั้งชื่อ: `VIP_TABLE_PRO_MAIN`
3. เลือก Template แบบ **Large (6 ช่อง: 2 แถว × 3 คอลัมน์)** ขนาด `2500 × 1686 px`
4. อัปโหลดไฟล์ภาพ `rich-menu/rich-menu.png`
5. ตั้งค่า Action ทั้ง 6 ช่อง (อ้างอิงพิกัดได้จาก `rich-menu/rich-menu-areas.json`):
   - **ช่อง 1 (บนซ้าย) - เติมชิป:** Type = `Text` -> `เติมชิป` (หรือ `Postback` -> `action=deposit` ถ้าต่อ Webhook)
   - **ช่อง 2 (บนกลาง) - ถอนชิป:** Type = `Text` -> `ถอนชิป` (หรือ `Postback` -> `action=withdraw`)
   - **ช่อง 3 (บนขวา) - วิธีเข้าคลับ:** Type = `Text` -> `วิธีเข้าคลับ` (หรือ `Postback` -> `action=club_guide`)
   - **ช่อง 4 (ล่างซ้าย) - โปรโมชั่น:** Type = `Text` -> `โปรโมชั่น` (หรือ `Postback` -> `action=promotion`)
   - **ช่อง 5 (ล่างกลาง) - กติกา & เรทชิป:** Type = `Text` -> `กติกา` (หรือ `Postback` -> `action=rules`)
   - **ช่อง 6 (ล่างขวา) - ติดต่อแอดมิน:** Type = `Text` -> `ติดต่อแอดมิน` (หรือ `Postback` -> `action=contact_admin`)

---

## ส่วนที่ 3: ตั้งค่า LINE Developers Console (สำหรับระบบ Webhook)

1. เข้า [LINE Developers Console](https://developers.line.biz/console/) เลือก Provider และ Channel ของ `VIP TABLE - PRO`
2. แท็บ **Basic settings**:
   - คัดลอก **Channel secret** เก็บไว้ใส่ใน `.env`
3. แท็บ **Messaging API**:
   - กด Issue **Channel access token (long-lived)** เก็บไว้ใส่ใน `.env`
   - ใส่ **Webhook URL** เช่น `https://your-domain.com/webhook` (หากเทสบนเครื่องใช้ `ngrok http 3000` แล้วนำ URL `https://xxxx.ngrok-free.app/webhook` มาใส่)
   - กดปุ่ม **Verify** (ต้องขึ้น `Success`)
   - เปิด **Use webhook**
4. หา **Admin Group ID** (เพื่อให้บอทแจ้งเตือนสลิปเข้ากลุ่มแอดมิน):
   - เชิญบอท `VIP TABLE - PRO` เข้าไปในกลุ่ม LINE ของทีมแอดมิน
   - พิมพ์ `!groupid` ในกลุ่มนั้น (Webhook จะตอบกลับ Group ID หรือ log ออกมาใน console)
   - นำ Group ID มาใส่ใน `.env` ที่ตัวแปร `ADMIN_GROUP_ID`
