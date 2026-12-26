# X-CLUB POKER — Frontend Prototype & Game Engine Suite (Developer Handoff)

ต้นแบบระบบแอปโป๊กเกอร์และเกมไพ่ระบบ **Club & Union** แบบครบวงจร (Zero-dependency HTML5 / CSS3 / Vanilla ES6+) ออกแบบตามแนวคิด **Fair-Play 100%** (สไตล์ Natural8 / X-Poker / KKPoker) และมุมมอง **โต๊ะแนวตั้ง (Portrait Mobile-First)** ทุกเกม

---

## 1. วิธีรันโปรเจกต์ (Local Quickstart)

ไม่ต้องติดตั้ง Library ใดๆ สามารถรันได้ 2 วิธี:

1. **ผ่าน PowerShell Local HTTP Server (แนะนำ):**
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\start.ps1
   ```
   เปิดเบราว์เซอร์ที่ `http://localhost:8080/`
2. **หรือใช้ Static Server ทั่วไป** (เช่น `npx serve .` หรือ VS Code Live Server) หรือเปิดไฟล์ `index.html` โดยตรง

---

## 2. โครงสร้างไฟล์ (`poker-app/`)

```text
poker-app/
├── index.html            # โครงสร้างหน้า Lobby, Poker Table, Specialty Game View และ Modals ทั้งหมด
├── styles.css            # ธีม Matte Dark Slate & Forest Green + Portrait Round Tables + Dynamic Streak Auras
├── start.ps1             # สคริปต์รัน HTTP Server บนพอร์ต 8080 (Windows PowerShell)
└── js/
    ├── evaluator.js      # ตัวประเมินไพ่ NLH (7 ใบ), PLO4 (บังคับ 2 มือ + 3 บอร์ด), 6+ Short Deck
    ├── engine.js         # State Machine หลักสำหรับ NLH, PLO4, 6+ Short Deck, AoF, MTT
    ├── chinese-games.js  # Engine & Portrait Round-Table UI สำหรับ สามกอง, สามกองป๊อกเด้ง, OFC, Badugi, Big 2
    ├── store.js          # ระบบ Club, Union, Cashier, VIP Pass, Rake, Jackpot, CSV Report (localStorage)
    ├── app.js            # Main UI Controller เชื่อม Store + Engines + Timer + Hand Replay
    └── audio.js          # Web Audio API Sound Synthesizer (ไม่ต้องใช้ไฟล์เสียงภายนอก)
```

---

## 3. รายชื่อ 10 เกมที่รองรับและกติกาสำคัญ

### กลุ่มที่ 1: Community Card Engine (`js/engine.js` + `js/evaluator.js`)
1. **NLH (No-Limit Texas Hold'em):** รองรับ 6-Max / 9-Max, Side Pots, Bomb Pot, Run It Twice (2x), Straddle, Rabbit Hunt, Action Timer 15s + Time Bank (+15s), Hand Replay ย้อนหลังทีละจังหวะ
2. **PLO4 (Pot-Limit Omaha 4-Card):** แจก 4 ใบ บังคับใช้ **2 ใบจากมือ + 3 ใบจากบอร์ด**, จำกัด Bet/Raise สูงสุดที่ขนาด Pot (`getPotLimitMax`)
3. **6+ Short Deck:** สำรับ 36 ใบ (`6..A`), ทุกคนวาง Ante, **Flush ชนะ Full House**, Straight ต่ำสุดคือ `A-6-7-8-9`
4. **AoF (All-in or Fold):** บังคับ Action เฉพาะ `Fold` หรือ `All-In` (ซ่อน Rebuy / Bomb / Straddle)
5. **MTT (Tournament):** ชิปเริ่มต้นเท่ากัน (1,500), Blind Level เลื่อนอัตโนมัติ, คัดคนออกเมื่อชิปหมด, จ่ายเงินรางวัลเฉพาะผู้ติดอันดับ Prize Pool (ป้องกันการกด Leave เพื่อดึงชิปทัวร์นาเมนต์เข้ากระเป๋าคลับ)

### กลุ่มที่ 2: Specialty & Asian Card Games (`js/chinese-games.js`)
6. **สามกอง 13 ใบ (`SAMGONG`):** จัดไพ่เอง `Front (3) / Mid (5) / Back (5)`, ตรวจ **FOUL!** ระดับ Kicker แบบ Real-time (สเกล Base-15 เดียวกัน), โบนัส Scoop `+3`, เปิดเทียบครบ 3 แถวหลังจบตา
7. **สามกองป๊อกเด้ง (`POK_SAMGONG`):** จัดไพ่ 3 แถว คิดแต้ม mod 10 (`0–9 แต้ม`, เฉพาะ 2 ใบถึงเรียก `ป๊อก 8/9`), ตรวจ `ตอง (5x)`, `เซียน J/Q/K (3x)`, `เรียง (3x)`, `เรียงฟลัช (5x)`, และ `2–3 เด้ง`
8. **OFC Pineapple (`OFC`):** วางไพ่รอบแรก 5 ใบ รอบถัดไปแจกทีละ 3 ใบ (วาง 2 ทิ้ง 1) จนครบ 13 ใบ พร้อมตรวจ `FANTASYLAND` (`QQ+` แถวหน้าโดยไม่ฟาวล์)
9. **Badugi (`BADUGI`):** ไพ่ 4 ใบ Lowball Draw (`A` ต่ำสุด ดอกไม่ซ้ำ-แต้มไม่ซ้ำ) มี **รอบเดิมพัน (`Fold / Check / Bet`)** คั่นระหว่างการเปลี่ยนไพ่ 3 รอบ
10. **Big 2 / ไพ่ใหญ่สอง (`BIG2`):**
    * ลำดับดอก: **`♠ (โพดำ) > ♥ (โพแดง) > ♦ (ข้าวหลามตัด) > ♣ (ดอกจิก)`** (`3♣` ต่ำสุด, `2♠` สูงสุด)
    * **ตาแรก (Round 1):** ผู้ถือ `3♣` เปิดก่อน และชุดแรกที่ลงต้องมี `3♣`
    * **ตาถัดไป (Round 2+):** ผู้ชนะตาก่อนหน้าเปิดก่อน
    * ตัวคูณท้ายเกม: เหลือ 8–9 ใบคูณ `2x`, เหลือ 10+ ใบคูณ `3x`

---

## 4. กฎเหล็กด้าน Product & Fair-Play (ห้ามละเมิดเมื่อต่อยอด Backend)

1. **Fair-Play 100% (No AI Assist / No HUD):**
   * ห้ามมีปุ่ม `Auto Arrange` ช่วยจัดไพ่ให้ผู้เล่นในสามกอง / ป๊อกเด้ง / OFC
   * ห้ามมีระบบ Built-in HUD ส่องสถิติ VPIP/PFR ของคู่แข่ง
2. **VIP Subscription เน้น Cosmetic & Comfort เท่านั้น:**
   * สิทธิ์ VIP ใช้สำหรับ **Rabbit Hunt** (รันดูไพ่ที่ยังไม่เปิดหลังจบตา), กรอบโปรไฟล์, Time Bank พิเศษ — ห้ามมีฟีเจอร์ที่ทำให้ได้เปรียบในการเล่น
3. **Dynamic Streak Auras (สไตล์ Natural8):**
   * `COLD` (ออร่าน้ำแข็งหมุน): แพ้ติดกัน ≥ 2 ตา
   * `HOT` (ออร่าไฟส้มหมุน): ชนะติดกัน 2 ตา
   * `ON FIRE` (ออร่าไฟพลาสมาทอง-แดง): ชนะติดกัน ≥ 3 ตา หรือชนะด้วยไพ่ **Full House ขึ้นไป**
4. **Unified Rake System (`per_hand` & `per_session`):**
   * `per_hand`: หักเรค % จากกำไรสุทธิของผู้ชนะรายตา (Cap ตาม BB)
   * `per_session`: สะสมกำไรสุทธิครบ `20` หรือ `30` ตาแล้วหักเรคครั้งเดียว (หากกดออกจากโต๊ะก่อนครบยกและมีกำไรสุทธิ ระบบต้องหักเรคค้างทันทีตอน Cashout เพื่อกันการหนีเรค)

---

## 5. แผนงานสำหรับทีม Backend Developer (Production Roadmap)

1. **Multiplayer Server & Authoritative RNG:**
   * ย้าย `evaluator.js`, `engine.js`, และตรรกะตัดสินผลใน `chinese-games.js` ไปรันบน **Node.js (TypeScript) / Go + WebSocket (Socket.IO)**
   * สุ่มไพ่ด้วย Cryptographically Secure RNG ฝั่ง Server เท่านั้น และ **ห้ามส่งไพ่ของคู่แข่งหรือไพ่ในกองที่ยังไม่เปิดไปที่ Client เด็ดขาด**
2. **Database & Double-Entry Chip Ledger:**
   * ใช้ **PostgreSQL** เก็บ Users, Unions, Clubs, Memberships (`Owner / Super Agent / Agent / Member`), Hand Histories และ **Double-Entry Ledger** สำหรับทุกการเคลื่อนไหวของชิป (Send, Claim, Table Buy-in/Escrow, Rake, Jackpot, Cashout)
   * ใช้ **Redis** เก็บ Live Table State & Session Reconnection
3. **LINE OA & LIFF Integration:**
   * เชื่อมระบบ Login ผ่าน **LINE LIFF** เข้ากับระบบ Webhook ในโฟลเดอร์ `../webhook` เพื่อผูก LINE User ID เข้ากับ Club ID & Referral/Agent ID อัตโนมัติ
4. **Anti-Cheat & Security:**
   * บังคับตรวจ **IP & GPS Distance Check** จริงฝั่ง Server ก่อนอนุญาตให้นั่งโต๊ะเดียวกัน
   * บันทึก **Admin Audit Log** ทุกครั้งที่มีการ Send / Claim ชิป
