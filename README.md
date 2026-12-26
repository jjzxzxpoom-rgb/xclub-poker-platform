# X-CLUB POKER & VIP TABLE - PRO | Complete Platform Repository

Repository รวมระบบแอปเกมไพ่ระบบคลับ **X-CLUB POKER** (ครบ 10 เกม) และชุดระบบดูแลสมาชิก **LINE Official Account (Webhook + Rich Menu + SOP)** พร้อมส่งต่อให้ทีมนักพัฒนาต่อยอดขึ้นระบบ Production Multiplayer

---

## โครงสร้างโปรเจกต์

```text
LineOA Xpoker/
├── README.md                          # เอกสารภาพรวมทั้งโปรเจกต์
├── poker-app/                         # แอปเกมไพ่ระบบ Club & Union ครบ 10 เกม (Frontend & Game Engines)
│   ├── README.md                      # คู่มือสถาปัตยกรรม & Handoff Spec สำหรับทีม Dev
│   ├── index.html                     # หน้า Lobby, โต๊ะแนวตั้ง (Portrait), Admin/Cashier/VIP Modals
│   ├── styles.css                     # ธีม Matte Dark Slate & Forest Green + Dynamic Streak Auras
│   ├── start.ps1                      # สคริปต์รัน Local HTTP Server (http://localhost:8080)
│   └── js/
│       ├── evaluator.js               # Hand Evaluator (NLH, PLO4, 6+ Short Deck)
│       ├── engine.js                  # Poker State Machine (NLH, PLO4, 6+, AoF, MTT + Replay)
│       ├── chinese-games.js           # สามกอง, สามกองป๊อกเด้ง, OFC, Badugi, Big 2
│       ├── store.js                   # Club/Union/VIP/Rake (Per-Hand & Per-Session)/Jackpot Store
│       ├── app.js                     # UI Controller & Timer/Replay Manager
│       └── audio.js                   # Web Audio Synthesizer
├── docs/
│   ├── 01-line-oa-copywriting.md      # ข้อความทักทาย, Auto-Reply, 8 Saved Replies, Tags, Note
│   ├── 02-admin-sop-manual.md         # คู่มือแอดมิน (Flow เติม-ถอน, กันสลิปปลอม, กันโดนแบน)
│   └── 03-line-developers-setup.md    # ขั้นตอนตั้งค่า LINE OA & LINE Developers Console
├── rich-menu/
│   ├── rich-menu.html                 # ต้นฉบับ Rich Menu 2500×1686 px (HTML/CSS)
│   ├── rich-menu.png                  # ภาพความละเอียดสูงต้นฉบับ
│   ├── rich-menu.jpg                  # ภาพสำหรับอัปโหลดขึ้น LINE OA (< 1 MB)
│   └── rich-menu-areas.json           # พิกัดปุ่ม 6 ช่องและ Action สำหรับ LINE API
└── webhook/
    ├── package.json                   # Zero-dependency Node.js (>= 18)
    ├── .env.example                   # ตัวอย่างค่า Environment Variables
    ├── src/                           # LINE Messaging API Webhook Server & Flex Messages
    └── test/                          # Unit Tests (รันด้วย node --test)
```

---

## วิธีเริ่มต้นใช้งาน

### แบบที่ 0: รันแอปเกม X-CLUB POKER (ครบ 10 เกม)
อ่านรายละเอียดสถาปัตยกรรมทั้งหมดสำหรับส่งต่อทีม Dev ได้ที่ [poker-app/README.md](poker-app/README.md)
```powershell
powershell -ExecutionPolicy Bypass -File .\poker-app\start.ps1
# เปิดเบราว์เซอร์ที่ http://localhost:8080/
```

### แบบที่ 1: ใช้งานเฉพาะแอดมินตอบมือ (ไม่ต้องรันเซิร์ฟเวอร์)
1. นำข้อความจาก [01-line-oa-copywriting.md](docs/01-line-oa-copywriting.md) ไปตั้งค่าใน LINE OA Manager
2. อัปโหลดภาพ [rich-menu.jpg](rich-menu/rich-menu.jpg) เป็น Rich Menu 6 ช่อง ตามคู่มือ [03-line-developers-setup.md](docs/03-line-developers-setup.md)
3. ส่ง [02-admin-sop-manual.md](docs/02-admin-sop-manual.md) ให้ทีมแอดมินใช้เป็นมาตรฐานเดียวกัน

### แบบที่ 2: รันระบบ Webhook + Flex Message + แจ้งเตือนสลิปเข้ากลุ่มแอดมิน
*(ต้องติดตั้ง Node.js เวอร์ชัน 18 ขึ้นไป)*

```bash
cd webhook
cp .env.example .env
# แก้ไขไฟล์ .env ใส่ LINE_CHANNEL_SECRET และ LINE_CHANNEL_ACCESS_TOKEN

# รัน Unit Tests
npm test

# รัน Webhook Server
npm start
```

ทดสอบ Health Check ได้ที่ `GET http://localhost:3000/health` และตั้งค่า Webhook URL บน LINE Developers Console เป็น `https://<your-domain>/webhook`
