/**
 * Specialty Club Card Games Suite (Portrait Round-Table Edition)
 * Supports:
 * - SAMGONG (สามกอง 13 ใบ / Chinese Poker) — Fair play (no AI assist), exact foul check, full 3-row breakdown
 * - POK_SAMGONG (สามกองป๊อกเด้ง / Thai Pok Deng 3-row)
 * - OFC (Open Face Chinese Pineapple) — Portrait round table + Fantasyland check
 * - BADUGI (4-Card Draw Lowball) — Portrait round table + Betting & Draw phases
 * - BIG2 (ไพ่ใหญ่สอง / Big Two) — ♠ > ♥ > ♦ > ♣, Round 1 enforces 3♣, Round 2+ winner leads,
 *                               step-by-step bot turns with PASS/PLAY badges & exact 5-card Big 2 ranking
 */
(function (global) {
  const SUITS = ['s', 'h', 'd', 'c'];
  const SUIT_SYM = { s: '♠', h: '♥', d: '♦', c: '♣' };
  const RED_SUITS = new Set(['h', 'd']);
  const RANK_STR = { 2: '2', 3: '3', 4: '4', 5: '5', 6: '6', 7: '7', 8: '8', 9: '9', 10: '10', 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };
  // Big 2 Suit Order: ♠ (4) > ♥ (3) > ♦ (2) > ♣ (1)
  const BIG2_SUIT_VAL = { c: 1, d: 2, h: 3, s: 4 };

  const AI_PLAYERS = [
    { name: 'Somchai_Pro', avatar: 'SP', color: '#2c7a57' },
    { name: 'NongPloy99', avatar: 'NP', color: '#6b4c7a' },
    { name: 'Shark_BKK', avatar: 'SB', color: '#3d6e78' }
  ];

  function createDeck() {
    const deck = [];
    for (const suit of SUITS) {
      for (let rank = 2; rank <= 14; rank++) deck.push({ rank, suit });
    }
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    return deck;
  }

  function cardKey(c) { return `${c.rank}${c.suit}`; }
  function big2RankVal(r) { return r === 2 ? 15 : r; } // 3..14(A), 15(2)

  function createCardHtml(c, selected = false, sm = false) {
    const red = RED_SUITS.has(c.suit) ? 'red' : 'black';
    return `<div class="sp-card ${red} ${sm ? 'sm' : ''} ${selected ? 'selected' : ''}">
      <span class="sp-rank">${RANK_STR[c.rank]}</span>
      <span class="sp-suit">${SUIT_SYM[c.suit]}</span>
    </div>`;
  }

  // ==================== EVALUATORS ====================
  function eval3CardPoker(cards) {
    if (!cards || cards.length !== 3) return { score: 0, category: 0, tiebreakers: [0, 0, 0], name: '—' };
    const ranks = cards.map(c => c.rank).sort((a, b) => b - a);
    let category = 0, tiebreakers = ranks, name = `${RANK_STR[ranks[0]]} High`;
    if (ranks[0] === ranks[1] && ranks[1] === ranks[2]) {
      category = 3;
      tiebreakers = [ranks[0], 0, 0];
      name = `Trips ${RANK_STR[ranks[0]]}`;
    } else if (ranks[0] === ranks[1] || ranks[1] === ranks[2]) {
      category = 1;
      const pair = ranks[1];
      const kicker = ranks[0] === pair ? ranks[2] : ranks[0];
      tiebreakers = [pair, kicker, 0];
      name = `Pair ${RANK_STR[pair]}`;
    }
    // Same base-15 scoring scale as PokerEvaluator.evaluate5 so direct comparison is 100% exact!
    let score = category * Math.pow(15, 5);
    for (let i = 0; i < tiebreakers.length; i++) {
      score += tiebreakers[i] * Math.pow(15, 4 - i);
    }
    return { score, category, tiebreakers, name };
  }

  function evalPokRow(cards) {
    if (!cards || cards.length === 0) return { score: 0, name: '—', mult: 1 };
    const vals = cards.map(c => (c.rank >= 10 && c.rank <= 13 ? 0 : c.rank === 14 ? 1 : c.rank));
    const sum = vals.reduce((a, b) => a + b, 0) % 10;
    const allSameSuit = cards.every(c => c.suit === cards[0].suit);
    const mult = allSameSuit && cards.length >= 2 ? (cards.length >= 3 ? 3 : 2) : 1;
    // 3-card special hands: ตอง > เซียน (J/Q/K ล้วน) > เรียง
    if (cards.length === 3) {
      if (cards[0].rank === cards[1].rank && cards[1].rank === cards[2].rank) {
        return { score: 600 + cards[0].rank, name: `ตอง ${RANK_STR[cards[0].rank]} (5x)`, mult: 5 };
      }
      if (cards.every(c => c.rank >= 11 && c.rank <= 13)) {
        return { score: 450, name: `เซียน (3x)`, mult: 3 };
      }
      const s = cards.map(c => c.rank).sort((a, b) => a - b);
      if (s[2] - s[1] === 1 && s[1] - s[0] === 1) {
        return { score: 400 + s[2], name: `เรียง${allSameSuit ? 'ฟลัช (5x)' : ' (3x)'}`, mult: allSameSuit ? 5 : 3 };
      }
    }
    const isPok = cards.length === 2 && (sum === 8 || sum === 9);
    const label = isPok ? `ป๊อก ${sum}` : `${sum} แต้ม`;
    const base = isPok ? 300 + sum * 10 : sum * 10;
    return {
      score: base + mult,
      name: `${label}${mult > 1 ? ` (${mult} เด้ง)` : ''}`,
      mult
    };
  }

  function checkSamgongFoulStatic(rows) {
    if (!rows || rows.front.length !== 3 || rows.mid.length !== 5 || rows.back.length !== 5) return false;
    const ef = eval3CardPoker(rows.front);
    const em = global.PokerEvaluator.evaluate5(rows.mid, 'NLH');
    const eb = global.PokerEvaluator.evaluate5(rows.back, 'NLH');
    // Exact score comparison (Front <= Mid <= Back using matching base-15 category+rank+kicker encoding)
    return eb.score < em.score || em.score < ef.score;
  }

  function autoArrangeBot13(cards13, isPokMode) {
    const sorted = [...cards13].sort((a, b) => b.rank - a.rank);
    let best = null;
    for (let trial = 0; trial < 32; trial++) {
      const pool = trial === 0 ? sorted : [...cards13].sort(() => Math.random() - 0.5);
      const back = pool.slice(0, 5);
      const mid = pool.slice(5, 10);
      const front = pool.slice(10, 13);
      if (isPokMode) {
        const s = evalPokRow(front).score + evalPokRow(mid).score + evalPokRow(back).score;
        if (!best || s > best.total) best = { front, mid, back, total: s };
      } else {
        const foul = checkSamgongFoulStatic({ front, mid, back });
        const ef = eval3CardPoker(front);
        const em = global.PokerEvaluator.evaluate5(mid, 'NLH');
        const eb = global.PokerEvaluator.evaluate5(back, 'NLH');
        const s = (!foul ? 1e12 : 0) + eb.score + em.score + ef.score;
        if (!best || s > best.total) best = { front, mid, back, total: s };
      }
    }
    return { front: best.front, mid: best.mid, back: best.back };
  }

  // Exact Badugi evaluator
  function evalBadugi(cards4) {
    const n = cards4.length;
    let best = { size: 0, ranksDesc: [99], cards: [] };
    for (let mask = 1; mask < (1 << n); mask++) {
      const sub = [];
      const suits = new Set();
      const ranks = new Set();
      let ok = true;
      for (let i = 0; i < n; i++) {
        if (mask & (1 << i)) {
          const c = cards4[i];
          const rLow = c.rank === 14 ? 1 : c.rank;
          if (suits.has(c.suit) || ranks.has(rLow)) { ok = false; break; }
          suits.add(c.suit);
          ranks.add(rLow);
          sub.push({ ...c, rLow });
        }
      }
      if (!ok) continue;
      const ranksDesc = sub.map(c => c.rLow).sort((a, b) => b - a);
      let better = false;
      if (sub.length > best.size) better = true;
      else if (sub.length === best.size) {
        for (let i = 0; i < ranksDesc.length; i++) {
          if (ranksDesc[i] !== best.ranksDesc[i]) {
            better = ranksDesc[i] < best.ranksDesc[i];
            break;
          }
        }
      }
      if (better) best = { size: sub.length, ranksDesc, cards: sub };
    }
    const label = `${best.size}-Card ${best.ranksDesc.map(r => r === 1 ? 'A' : RANK_STR[r]).join('-')}`;
    return { size: best.size, ranksDesc: best.ranksDesc, name: label, cards: best.cards };
  }

  function compareBadugi(a, b) {
    if (a.size !== b.size) return a.size - b.size;
    for (let i = 0; i < a.ranksDesc.length; i++) {
      if (a.ranksDesc[i] !== b.ranksDesc[i]) return b.ranksDesc[i] - a.ranksDesc[i];
    }
    return 0;
  }

  // Exact Big 2 Evaluator (♠ > ♥ > ♦ > ♣, 2 highest)
  function evalBig2Five(cards) {
    const sortedB2 = [...cards].sort((a, b) => big2RankVal(a.rank) - big2RankVal(b.rank) || BIG2_SUIT_VAL[a.suit] - BIG2_SUIT_VAL[b.suit]);
    const isFlush = cards.every(c => c.suit === cards[0].suit);
    const ranksStd = cards.map(c => c.rank).sort((a, b) => a - b);
    const uniq = [...new Set(ranksStd)];
    let isStraight = false;
    let straightTopCard = sortedB2[4];
    if (uniq.length === 5) {
      if (uniq[4] - uniq[0] === 4) {
        isStraight = true;
        // Highest card by Big 2 value
        straightTopCard = sortedB2[4];
      } else if (uniq[0] === 2 && uniq[1] === 3 && uniq[2] === 4 && uniq[3] === 5 && uniq[4] === 14) {
        // A-2-3-4-5 straight (2 is top in Big 2!)
        isStraight = true;
        straightTopCard = sortedB2[4];
      } else if (uniq[0] === 2 && uniq[1] === 3 && uniq[2] === 4 && uniq[3] === 5 && uniq[4] === 6) {
        isStraight = true;
        straightTopCard = sortedB2[4];
      }
    }

    const counts = new Map();
    cards.forEach(c => counts.set(c.rank, (counts.get(c.rank) || 0) + 1));
    const groups = [...counts.entries()].sort((a, b) => b[1] - a[1] || big2RankVal(b[0]) - big2RankVal(a[0]));

    const topScore = c => big2RankVal(c.rank) * 10 + BIG2_SUIT_VAL[c.suit];

    if (isFlush && isStraight) {
      return { type: 'five', len: 5, cat: 5, score: 5e6 + topScore(straightTopCard), label: `Straight Flush (${RANK_STR[straightTopCard.rank]}${SUIT_SYM[straightTopCard.suit]})` };
    }
    if (groups[0][1] === 4) {
      return { type: 'five', len: 5, cat: 4, score: 4e6 + big2RankVal(groups[0][0]) * 100, label: `Four of a Kind (${RANK_STR[groups[0][0]]})` };
    }
    if (groups[0][1] === 3 && groups[1][1] === 2) {
      return { type: 'five', len: 5, cat: 3, score: 3e6 + big2RankVal(groups[0][0]) * 100, label: `Full House (${RANK_STR[groups[0][0]]})` };
    }
    if (isFlush) {
      const suitVal = BIG2_SUIT_VAL[cards[0].suit];
      return { type: 'five', len: 5, cat: 2, score: 2e6 + suitVal * 10000 + big2RankVal(sortedB2[4].rank) * 100, label: `Flush (${SUIT_SYM[cards[0].suit]} ${RANK_STR[sortedB2[4].rank]})` };
    }
    if (isStraight) {
      return { type: 'five', len: 5, cat: 1, score: 1e6 + topScore(straightTopCard), label: `Straight (${RANK_STR[straightTopCard.rank]}${SUIT_SYM[straightTopCard.suit]})` };
    }
    return null;
  }

  function evalBig2Combo(cards) {
    if (!cards || cards.length === 0) return null;
    const sorted = [...cards].sort((a, b) => big2RankVal(a.rank) - big2RankVal(b.rank) || BIG2_SUIT_VAL[a.suit] - BIG2_SUIT_VAL[b.suit]);
    const top = sorted[sorted.length - 1];
    const topScore = big2RankVal(top.rank) * 10 + BIG2_SUIT_VAL[top.suit];

    if (cards.length === 1) return { type: 'single', len: 1, score: topScore, label: `Single ${RANK_STR[top.rank]}${SUIT_SYM[top.suit]}` };
    if (cards.length === 2 && cards[0].rank === cards[1].rank) return { type: 'pair', len: 2, score: topScore, label: `Pair ${RANK_STR[top.rank]}${SUIT_SYM[top.suit]}` };
    if (cards.length === 3 && cards.every(c => c.rank === cards[0].rank)) return { type: 'triple', len: 3, score: topScore, label: `Triple ${RANK_STR[top.rank]}` };
    if (cards.length === 5) return evalBig2Five(cards);
    return null;
  }

  function beatsBig2(next, current) {
    if (!next) return false;
    if (!current) return true;
    if (next.len !== current.len) return false;
    return next.score > current.score;
  }

  // ==================== CONTROLLER CLASS ====================
  class SpecialtyGameController {
    constructor(containerEl, clubId, tableConfig, userProfile, chips, onLeave) {
      this.el = containerEl;
      this.clubId = clubId;
      this.config = tableConfig;
      this.variant = tableConfig.variant;
      this.user = userProfile;
      this.heroChips = chips;
      this.onLeave = onLeave;

      this.selectedKey = null;
      this.selectedRow = null;
      this.selectedSet = new Set();
      this.roundResult = null;

      this.rakeMode = tableConfig.rakeMode || 'per_hand';
      this.sessionHands = tableConfig.sessionHands || 20;
      this.handInSession = 0;
      this.sessionNet = 0;
      this.lastRake = 0;

      this.big2PrevWinner = null;
      this.big2ActiveSeat = -1; // -1=Hero, 0/1/2=opps index
      this.big2MustUse3C = false;
      this._timers = [];
      this._destroyed = false;

      this.startNewRound();
    }

    schedule(fn, ms) {
      if (this._destroyed) return;
      const id = setTimeout(() => { if (!this._destroyed) fn(); }, ms);
      this._timers.push(id);
    }

    clearTimers() {
      this._timers.forEach(clearTimeout);
      this._timers = [];
    }

    destroy() {
      this._destroyed = true;
      this.clearTimers();
    }

    handleLeave() {
      // Prevent Per-Session rake dodging: settle accrued positive session net before cashout
      if (this.rakeMode === 'per_session' && this.sessionNet > 0) {
        const pct = (this.config.rakePct || 3) / 100;
        const rake = Math.floor(this.sessionNet * pct);
        if (rake > 0) {
          this.heroChips = Math.max(0, this.heroChips - rake);
          global.ClubStore.recordHandEconomics(this.clubId, { rakeAmount: rake });
        }
        this.sessionNet = 0;
      }
      this.destroy();
      this.onLeave(this.heroChips);
    }

    startNewRound() {
      this.clearTimers();
      this.selectedKey = null;
      this.selectedRow = null;
      this.selectedSet.clear();
      this.roundResult = null;
      this.deck = createDeck();

      if (this.variant === 'SAMGONG' || this.variant === 'POK_SAMGONG') this.initSamgong();
      else if (this.variant === 'OFC') this.initOFC();
      else if (this.variant === 'BADUGI') this.initBadugi();
      else if (this.variant === 'BIG2') this.initBig2();
      this.render();
    }

    settleRake(chipDelta) {
      const pct = (this.config.rakePct || 3) / 100;
      if (this.rakeMode === 'per_session') {
        this.handInSession++;
        this.sessionNet += chipDelta;
        this.lastRake = 0;
        if (this.handInSession >= this.sessionHands) {
          if (this.sessionNet > 0) {
            const rake = Math.floor(this.sessionNet * pct);
            this.heroChips = Math.max(0, this.heroChips - rake);
            this.lastRake = rake;
            global.ClubStore.recordHandEconomics(this.clubId, { rakeAmount: rake });
          }
          this.handInSession = 0;
          this.sessionNet = 0;
        }
        return 0;
      } else {
        this.handInSession++;
        if (chipDelta > 0 && pct > 0) {
          const rake = Math.floor(chipDelta * pct);
          this.lastRake = rake;
          global.ClubStore.recordHandEconomics(this.clubId, { rakeAmount: rake });
          return rake;
        }
        this.lastRake = 0;
        return 0;
      }
    }

    // ---------- SAMGONG / POK_SAMGONG ----------
    initSamgong() {
      const isPok = this.variant === 'POK_SAMGONG';
      // Fair play: deal Hero 13 RAW cards (no AI assist!)
      const heroCards = this.deck.splice(0, 13);
      this.heroRows = {
        front: heroCards.slice(0, 3),
        mid: heroCards.slice(3, 8),
        back: heroCards.slice(8, 13)
      };
      this.opps = AI_PLAYERS.map(p => ({
        ...p,
        rows: autoArrangeBot13(this.deck.splice(0, 13), isPok)
      }));
    }

    clickSamgongCard(rowName, key) {
      if (this.roundResult) return;
      if (!this.selectedKey) {
        this.selectedKey = key;
        this.selectedRow = rowName;
      } else if (this.selectedKey === key) {
        this.selectedKey = null;
        this.selectedRow = null;
      } else {
        const r1 = this.heroRows[this.selectedRow];
        const r2 = this.heroRows[rowName];
        const i1 = r1.findIndex(c => cardKey(c) === this.selectedKey);
        const i2 = r2.findIndex(c => cardKey(c) === key);
        if (i1 >= 0 && i2 >= 0) {
          const tmp = r1[i1]; r1[i1] = r2[i2]; r2[i2] = tmp;
        }
        this.selectedKey = null;
        this.selectedRow = null;
      }
      this.render();
    }

    compareSamgong() {
      const isPok = this.variant === 'POK_SAMGONG';
      const unit = this.config.bb;
      let totalPts = 0;
      const heroFoul = !isPok && checkSamgongFoulStatic(this.heroRows);
      const heroFantasyland = this.variant === 'OFC' && !heroFoul && eval3CardPoker(this.heroRows.front).score >= (1 * Math.pow(15, 5) + 12 * Math.pow(15, 4));

      const heroEval = isPok
        ? { front: evalPokRow(this.heroRows.front), mid: evalPokRow(this.heroRows.mid), back: evalPokRow(this.heroRows.back) }
        : {
            front: eval3CardPoker(this.heroRows.front),
            mid: global.PokerEvaluator.evaluate5(this.heroRows.mid, 'NLH'),
            back: global.PokerEvaluator.evaluate5(this.heroRows.back, 'NLH')
          };

      this.opps.forEach(op => {
        const opFoul = !isPok && checkSamgongFoulStatic(op.rows);
        const opEval = isPok
          ? { front: evalPokRow(op.rows.front), mid: evalPokRow(op.rows.mid), back: evalPokRow(op.rows.back) }
          : {
              front: eval3CardPoker(op.rows.front),
              mid: global.PokerEvaluator.evaluate5(op.rows.mid, 'NLH'),
              back: global.PokerEvaluator.evaluate5(op.rows.back, 'NLH')
            };
        let pts = 0;
        let wins = 0;
        const rowDiff = { front: 0, mid: 0, back: 0 };
        if (heroFoul && !opFoul) {
          pts = -6;
          op.tag = 'You Fouled (-6)';
        } else if (!heroFoul && opFoul) {
          pts = +6;
          op.tag = 'Opp Fouled (+6)';
        } else {
          ['front', 'mid', 'back'].forEach(row => {
            if (heroEval[row].score > opEval[row].score) {
              const d = isPok ? heroEval[row].mult : 1;
              pts += d; rowDiff[row] = +d; wins++;
            } else if (heroEval[row].score < opEval[row].score) {
              const d = isPok ? opEval[row].mult : 1;
              pts -= d; rowDiff[row] = -d;
            }
          });
          if (wins === 3) { pts += 3; op.tag = 'Scoop +3'; }
          else op.tag = `F:${fmtSign(rowDiff.front)} M:${fmtSign(rowDiff.mid)} B:${fmtSign(rowDiff.back)}`;
        }
        op.eval = opEval;
        op.heroVsOpp = pts;
        totalPts += pts;
      });

      const grossDelta = totalPts * unit;
      const rake = this.settleRake(grossDelta);
      const netDelta = grossDelta - rake;
      this.heroChips = Math.max(0, this.heroChips + netDelta);
      global.ClubStore.recordHandEconomics(this.clubId, { heroNet: netDelta });
      global.PokerAudio.win();

      this.roundResult = {
        heroEval,
        heroFoul,
        heroFantasyland,
        totalPts,
        chipDelta: netDelta,
        summary: `${heroFoul ? 'FOUL! · ' : ''}${heroFantasyland ? 'FANTASYLAND! · ' : ''}${fmtSign(totalPts)} pts (${fmtSign(netDelta)} chips${rake > 0 ? `, Rake -${rake}` : ''})`
      };
      this.render();
    }

    // ---------- OFC PINEAPPLE ----------
    initOFC() {
      this.ofcStage = 0;
      this.heroRows = { front: [], mid: [], back: [] };
      this.ofcHand = this.deck.splice(0, 5);
      this.opps = AI_PLAYERS.slice(0, 2).map(p => ({ ...p, rows: autoArrangeBot13(this.deck.splice(0, 13), false) }));
    }

    placeOFCCard(rowName) {
      if (this.roundResult || this.ofcHand.length === 0) return;
      const limit = rowName === 'front' ? 3 : 5;
      if (this.heroRows[rowName].length >= limit) return;
      const key = this.selectedKey || cardKey(this.ofcHand[0]);
      const idx = this.ofcHand.findIndex(c => cardKey(c) === key);
      if (idx < 0) return;
      this.heroRows[rowName].push(this.ofcHand.splice(idx, 1)[0]);
      this.selectedKey = null;

      const totalPlaced = this.heroRows.front.length + this.heroRows.mid.length + this.heroRows.back.length;
      if (totalPlaced < 13 && ((this.ofcStage === 0 && this.ofcHand.length === 0) || (this.ofcStage > 0 && this.ofcHand.length === 1))) {
        this.ofcStage++;
        this.ofcHand = this.deck.splice(0, 3);
      } else if (totalPlaced === 13) {
        this.ofcHand = [];
        this.compareSamgong();
        return;
      }
      this.render();
    }

    // ---------- BADUGI (With Betting & 3 Draw Phases) ----------
    initBadugi() {
      this.badugiDrawsLeft = 3;
      this.badugiPhase = 'BET'; // BET -> DRAW -> BET -> DRAW -> BET -> DRAW -> SHOWDOWN
      this.badugiPot = this.config.bb * 4;
      this.heroChips = Math.max(0, this.heroChips - this.config.bb);
      this.badugiHeroPut = this.config.bb;
      this.heroHand = this.deck.splice(0, 4);
      this.opps = AI_PLAYERS.map(p => ({ ...p, hand: this.deck.splice(0, 4), folded: false, status: 'In' }));
      this.badugiMsg = 'Betting Round 1 — Check, Bet, or Fold before Draw';
    }

    badugiBetAction(act) {
      if (this.roundResult || this.badugiPhase !== 'BET') return;
      if (act === 'fold') {
        global.PokerAudio.fold();
        this.roundResult = { summary: `You folded Badugi (-${this.badugiHeroPut.toLocaleString()} chips)` };
        global.ClubStore.recordHandEconomics(this.clubId, { heroNet: -this.badugiHeroPut });
        this.render();
        return;
      }
      if (act === 'bet') {
        const bet = Math.min(this.heroChips, this.config.bb * 2);
        this.heroChips -= bet;
        this.badugiHeroPut += bet;
        this.badugiPot += bet;
        global.PokerAudio.chip();
        let activeCount = 1;
        this.opps.forEach(op => {
          if (op.folded) return;
          const ev = evalBadugi(op.hand);
          if (ev.size >= 3 || Math.random() < 0.55) {
            this.badugiPot += bet;
            op.status = `Call ${bet}`;
            activeCount++;
          } else {
            op.folded = true;
            op.status = 'Fold';
          }
        });
        if (activeCount === 1) {
          this.finishBadugi(true);
          return;
        }
      } else {
        global.PokerAudio.check();
        this.opps.forEach(op => { if (!op.folded) op.status = 'Check'; });
      }

      if (this.badugiDrawsLeft <= 0) {
        this.finishBadugi(false);
      } else {
        this.badugiPhase = 'DRAW';
        this.badugiMsg = `Draw Phase (${this.badugiDrawsLeft} left) — Select cards to discard & draw`;
        this.render();
      }
    }

    doBadugiDraw(standPat = false) {
      if (this.roundResult || this.badugiPhase !== 'DRAW') return;
      this.badugiDrawsLeft--;
      if (!standPat) {
        this.heroHand = this.heroHand.map(c => this.selectedSet.has(cardKey(c)) ? this.deck.pop() : c);
      }
      this.selectedSet.clear();
      this.opps.forEach(op => {
        if (op.folded) return;
        const keep = evalBadugi(op.hand).cards.map(cardKey);
        let drew = 0;
        op.hand = op.hand.map(c => {
          if (!keep.includes(cardKey(c))) { drew++; return this.deck.pop(); }
          return c;
        });
        op.status = drew === 0 ? 'Pat' : `Draw ${drew}`;
      });
      global.PokerAudio.deal();
      this.badugiPhase = 'BET';
      this.badugiMsg = this.badugiDrawsLeft === 0 ? 'Final Betting Round — Bet, Check, or Fold' : `Betting Round — ${this.badugiDrawsLeft} draw(s) remaining`;
      this.render();
    }

    finishBadugi(allFolded = false) {
      const heroEv = evalBadugi(this.heroHand);
      let best = { name: this.user.name, ev: heroEv, isHero: true };
      if (!allFolded) {
        this.opps.forEach(op => {
          if (op.folded) return;
          op.ev = evalBadugi(op.hand);
          if (compareBadugi(op.ev, best.ev) > 0) best = { name: op.name, ev: op.ev, isHero: false };
        });
      }
      if (best.isHero) {
        const profit = this.badugiPot - this.badugiHeroPut;
        const rake = this.settleRake(profit);
        const payout = this.badugiPot - rake;
        this.heroChips += payout;
        global.ClubStore.recordHandEconomics(this.clubId, { heroNet: payout - this.badugiHeroPut });
        global.PokerAudio.win();
        this.roundResult = { summary: `You win Badugi pot (${payout.toLocaleString()}${rake > 0 ? `, Rake -${rake}` : ''}) with ${heroEv.name}` };
      } else {
        this.settleRake(-this.badugiHeroPut);
        global.ClubStore.recordHandEconomics(this.clubId, { heroNet: -this.badugiHeroPut });
        this.roundResult = { summary: `${best.name} wins Badugi pot (${this.badugiPot.toLocaleString()}) with ${best.ev.name}` };
      }
      this.render();
    }

    // ---------- BIG 2 (♠ > ♥ > ♦ > ♣, Round 1 enforces 3♣, Round 2+ winner leads, Step-by-Step Bot Pacing) ----------
    initBig2() {
      this.heroHand = this.deck.splice(0, 13).sort((a, b) => big2RankVal(a.rank) - big2RankVal(b.rank) || BIG2_SUIT_VAL[a.suit] - BIG2_SUIT_VAL[b.suit]);
      this.opps = AI_PLAYERS.map(p => ({
        ...p,
        hand: this.deck.splice(0, 13).sort((a, b) => big2RankVal(a.rank) - big2RankVal(b.rank) || BIG2_SUIT_VAL[a.suit] - BIG2_SUIT_VAL[b.suit]),
        status: ''
      }));
      this.lastTrick = null;
      this.lastTrickCards = [];
      this.lastTrickOwner = '';
      this.passesInRow = 0;
      this.big2HeroStatus = '';

      let starterSeat = -1; // -1 = Hero, 0/1/2 = opps
      if (this.big2PrevWinner) {
        this.big2MustUse3C = false;
        if (this.big2PrevWinner === this.user.name) starterSeat = -1;
        else {
          const idx = this.opps.findIndex(o => o.name === this.big2PrevWinner);
          starterSeat = idx >= 0 ? idx : -1;
        }
      } else {
        this.big2MustUse3C = true;
        if (this.heroHand.some(c => c.rank === 3 && c.suit === 'c')) starterSeat = -1;
        else {
          const idx = this.opps.findIndex(o => o.hand.some(c => c.rank === 3 && c.suit === 'c'));
          starterSeat = idx >= 0 ? idx : -1;
        }
      }

      this.big2ActiveSeat = starterSeat;
      if (starterSeat === -1) {
        this.big2Log = this.big2MustUse3C ? 'Your turn — Opening play must include 3♣' : 'Your turn (Previous winner) — Lead any valid hand';
      } else {
        this.big2Log = `${this.opps[starterSeat].name} starts (${this.big2MustUse3C ? 'holds 3♣' : 'previous winner'})...`;
        this.schedule(() => this.stepBig2Bot(starterSeat), 650);
      }
    }

    big2Multiplier(cardsLeft) {
      if (cardsLeft >= 10) return 3;
      if (cardsLeft >= 8) return 2;
      return 1;
    }

    playBig2Hero() {
      if (this.roundResult || this.big2ActiveSeat !== -1) return;
      const chosen = this.heroHand.filter(c => this.selectedSet.has(cardKey(c)));
      if (this.big2MustUse3C && !chosen.some(c => c.rank === 3 && c.suit === 'c')) {
        this.big2Log = 'First play of Round 1 MUST include 3♣!';
        this.render();
        return;
      }
      const combo = evalBig2Combo(chosen);
      if (!combo || !beatsBig2(combo, this.lastTrick)) {
        this.big2Log = this.lastTrick ? `Must beat ${this.lastTrick.label} (same card count)` : 'Invalid combo (Single / Pair / Triple / 5-Card)';
        this.render();
        return;
      }
      this.big2MustUse3C = false;
      this.heroHand = this.heroHand.filter(c => !this.selectedSet.has(cardKey(c)));
      this.selectedSet.clear();
      this.lastTrick = combo;
      this.lastTrickCards = chosen;
      this.lastTrickOwner = this.user.name;
      this.passesInRow = 0;
      this.opps.forEach(o => { o.status = ''; });
      this.big2HeroStatus = combo.label;
      this.big2Log = `You played ${combo.label}`;
      global.PokerAudio.chip();

      if (this.heroHand.length === 0) {
        const gross = this.opps.reduce((a, b) => a + b.hand.length * this.config.bb * this.big2Multiplier(b.hand.length), 0);
        const rake = this.settleRake(gross);
        const net = gross - rake;
        this.heroChips += net;
        this.big2PrevWinner = this.user.name;
        global.ClubStore.recordHandEconomics(this.clubId, { heroNet: net });
        global.PokerAudio.win();
        this.roundResult = { summary: `You win Big 2! +${net.toLocaleString()}${rake > 0 ? ` (Rake -${rake})` : ''} — You lead next!` };
        this.render();
        return;
      }

      this.big2ActiveSeat = 0;
      this.render();
      this.schedule(() => this.stepBig2Bot(0), 580);
    }

    passBig2Hero() {
      if (this.roundResult || this.big2ActiveSeat !== -1 || !this.lastTrick) return;
      this.selectedSet.clear();
      this.passesInRow++;
      this.big2HeroStatus = 'PASS';
      this.big2Log = 'You passed';
      global.PokerAudio.check();
      if (this.passesInRow >= 3) {
        this.lastTrick = null;
        this.lastTrickCards = [];
        this.passesInRow = 0;
      }
      this.big2ActiveSeat = 0;
      this.render();
      this.schedule(() => this.stepBig2Bot(0), 520);
    }

    findBotBig2Combo(hand, target, must3C = false) {
      if (must3C) {
        const c3 = hand.find(c => c.rank === 3 && c.suit === 'c');
        if (c3) {
          // Try pair of 3s first, else single 3♣
          const other3 = hand.find(c => c.rank === 3 && c.suit !== 'c');
          if (other3 && Math.random() < 0.45) {
            const pair = [c3, other3];
            return { cards: pair, combo: evalBig2Combo(pair) };
          }
          return { cards: [c3], combo: evalBig2Combo([c3]) };
        }
      }
      const len = target ? target.len : 1;
      if (len === 1) {
        for (let i = 0; i < hand.length; i++) {
          const combo = evalBig2Combo([hand[i]]);
          if (beatsBig2(combo, target)) return { cards: [hand[i]], combo };
        }
      } else if (len === 2) {
        for (let i = 0; i < hand.length - 1; i++) {
          if (hand[i].rank === hand[i + 1].rank) {
            const pair = [hand[i], hand[i + 1]];
            const combo = evalBig2Combo(pair);
            if (beatsBig2(combo, target)) return { cards: pair, combo };
          }
        }
      } else if (len === 3) {
        for (let i = 0; i < hand.length - 2; i++) {
          if (hand[i].rank === hand[i + 1].rank && hand[i].rank === hand[i + 2].rank) {
            const tri = [hand[i], hand[i + 1], hand[i + 2]];
            const combo = evalBig2Combo(tri);
            if (beatsBig2(combo, target)) return { cards: tri, combo };
          }
        }
      }
      return null;
    }

    stepBig2Bot(idx) {
      if (this._destroyed || this.roundResult) return;
      const op = this.opps[idx];
      if (!op) {
        this.big2ActiveSeat = -1;
        this.render();
        return;
      }

      if (this.lastTrickOwner === op.name || this.passesInRow >= 3) {
        this.lastTrick = null;
        this.lastTrickCards = [];
        this.passesInRow = 0;
        this.opps.forEach(o => { o.status = ''; });
        this.big2HeroStatus = '';
      }

      const move = this.findBotBig2Combo(op.hand, this.lastTrick, this.big2MustUse3C);
      if (move) {
        this.big2MustUse3C = false;
        const used = new Set(move.cards.map(cardKey));
        op.hand = op.hand.filter(c => !used.has(cardKey(c)));
        this.lastTrick = move.combo;
        this.lastTrickCards = move.cards;
        this.lastTrickOwner = op.name;
        this.passesInRow = 0;
        op.status = move.combo.label;
        this.big2Log = `${op.name} played ${move.combo.label}`;
        global.PokerAudio.chip();
      } else {
        this.passesInRow++;
        op.status = 'PASS';
        this.big2Log = `${op.name} passed`;
        global.PokerAudio.check();
      }

      if (op.hand.length === 0) {
        const mult = this.big2Multiplier(this.heroHand.length);
        const loss = this.heroHand.length * this.config.bb * mult;
        this.settleRake(-loss);
        this.heroChips = Math.max(0, this.heroChips - loss);
        this.big2PrevWinner = op.name;
        global.ClubStore.recordHandEconomics(this.clubId, { heroNet: -loss });
        this.roundResult = { summary: `${op.name} wins Big 2 (-${loss.toLocaleString()}${mult > 1 ? ` · ${mult}x` : ''}) — ${op.name} leads next!` };
        this.big2ActiveSeat = -1;
        this.render();
        return;
      }

      if (idx + 1 < this.opps.length) {
        this.big2ActiveSeat = idx + 1;
        this.render();
        this.schedule(() => this.stepBig2Bot(idx + 1), 580);
      } else {
        // Back to Hero
        if (this.lastTrickOwner === this.user.name || this.passesInRow >= 3) {
          this.lastTrick = null;
          this.lastTrickCards = [];
          this.passesInRow = 0;
          this.big2Log = 'Everyone passed — Your lead!';
        }
        this.big2ActiveSeat = -1;
        this.render();
      }
    }

    // ==================== RENDER ====================
    render() {
      const titleMap = {
        SAMGONG: 'สามกอง 13 ใบ',
        POK_SAMGONG: 'สามกองป๊อกเด้ง',
        OFC: 'OFC Pineapple',
        BADUGI: 'Badugi Lowball',
        BIG2: 'Big 2 (ไพ่ใหญ่สอง)'
      };

      let bodyHtml = '';
      if (this.variant === 'SAMGONG' || this.variant === 'POK_SAMGONG') bodyHtml = this.renderSamgongBody();
      else if (this.variant === 'OFC') bodyHtml = this.renderOFCBody();
      else if (this.variant === 'BADUGI') bodyHtml = this.renderBadugiBody();
      else if (this.variant === 'BIG2') bodyHtml = this.renderBig2Body();

      this.el.innerHTML = `
        <header class="table-topbar">
          <div class="table-topbar-left">
            <button id="sp-leave-btn" class="btn btn-secondary btn-sm">← Leave</button>
            <div class="table-info-pill">
              <span class="variant-badge">${this.variant}</span>
              <span>${titleMap[this.variant] || this.config.name}</span>
            </div>
          </div>
          <div class="table-topbar-right">
            <span class="mini-tag" title="ระบบเก็บเรคของโต๊ะนี้">${this.rakeMode === 'per_session' ? `Session ${this.handInSession}/${this.sessionHands} · ${this.config.rakePct || 3}%` : `Per-Hand ${this.config.rakePct || 3}%`}</span>
            <span class="jp-pill">Chips ${this.heroChips.toLocaleString()}</span>
            <button id="sp-new-hand" class="btn btn-gold btn-sm">New Hand</button>
          </div>
        </header>
        <div class="sp-stage">${bodyHtml}</div>
      `;

      this.el.querySelector('#sp-leave-btn').onclick = () => this.handleLeave();
      this.el.querySelector('#sp-new-hand').onclick = () => this.startNewRound();
      this.bindBodyEvents();
    }

    renderSamgongBody() {
      const isPok = this.variant === 'POK_SAMGONG';
      const evalRow = (r, isFront) => isPok ? evalPokRow(r).name : (isFront ? eval3CardPoker(r).name : global.PokerEvaluator.evaluate5(r, 'NLH').name);
      const isFoulNow = !isPok && checkSamgongFoulStatic(this.heroRows);

      const seatChip = (op, posClass) => {
        if (!op) return '';
        return `
          <div class="sp-tseat ${posClass}">
            <div class="sp-tseat-box">
              <span class="monogram-sm" style="background:${op.color}">${op.avatar}</span>
              <div class="sp-tseat-info">
                <span class="sp-tseat-name">${op.name}</span>
                <span class="sp-tseat-count ${this.roundResult ? (op.heroVsOpp >= 0 ? 'tx-pos' : 'tx-neg') : ''}">
                  ${this.roundResult ? `You ${fmtSign(op.heroVsOpp)}` : 'Arranging'}
                </span>
              </div>
            </div>
            <div class="sp-mini-backs"><span class="mini-back"></span><span class="mini-back"></span><span class="mini-back"></span></div>
          </div>
        `;
      };

      return `
        <div class="sp-portrait-table-wrap">
          <div class="sp-portrait-felt sp-felt-tall">
            <div class="sp-portrait-inner sp-inner-samgong">
              <div class="sp-center-log">
                ${this.roundResult ? this.roundResult.summary : `Tap 2 cards to swap · ${isPok ? 'Thai Pok Deng 3/5/5' : (isFoulNow ? '<span class="tx-neg">FOUL! (Front ≤ Mid ≤ Back)</span>' : '<span class="tx-pos">VALID (3/5/5)</span>')}`}
              </div>
              <div class="sp-hero-grid">
                ${['front', 'mid', 'back'].map(r => `
                  <div class="sp-row sp-row-compact">
                    <div class="sp-row-head"><strong>${r.toUpperCase()} (${this.heroRows[r].length})</strong><span class="muted">${evalRow(this.heroRows[r], r === 'front')}</span></div>
                    <div class="sp-cards-row">
                      ${this.heroRows[r].map(c => `<span data-sg-row="${r}" data-sg-key="${cardKey(c)}">${createCardHtml(c, this.selectedKey === cardKey(c), false)}</span>`).join('')}
                    </div>
                  </div>
                `).join('')}
              </div>
            </div>
            ${seatChip(this.opps[1], 'pos-top')}
            ${seatChip(this.opps[0], 'pos-left')}
            ${seatChip(this.opps[2], 'pos-right')}
          </div>

          <div class="sp-actions">
            ${!this.roundResult ? `<button id="sg-compare" class="btn btn-emerald">Confirm & Compare Hands</button>` : ''}
          </div>

          ${this.roundResult ? `
            <div class="sp-opps-grid">
              ${this.opps.map(op => `
                <div class="sp-opp-card">
                  <div class="sp-opp-head">
                    <span style="display:flex;align-items:center;gap:6px;">
                      <span class="monogram-sm" style="background:${op.color}">${op.avatar}</span>
                      <strong>${op.name}</strong>
                    </span>
                    <span class="${op.heroVsOpp >= 0 ? 'tx-pos' : 'tx-neg'}">${op.tag || fmtSign(op.heroVsOpp)}</span>
                  </div>
                  ${['front', 'mid', 'back'].map(r => `
                    <div class="sp-opp-row-labeled">
                      <span class="mini-tag">${r[0].toUpperCase()}</span>
                      <div class="sp-opp-row">${op.rows[r].map(c => createCardHtml(c, false, true)).join('')}</div>
                    </div>
                  `).join('')}
                </div>
              `).join('')}
            </div>
          ` : ''}
        </div>
      `;
    }

    renderOFCBody() {
      const seatChip = (op, posClass) => !op ? '' : `
        <div class="sp-tseat ${posClass}">
          <div class="sp-tseat-box">
            <span class="monogram-sm" style="background:${op.color}">${op.avatar}</span>
            <div class="sp-tseat-info">
              <span class="sp-tseat-name">${op.name}</span>
              <span class="sp-tseat-count">${this.roundResult ? `You ${fmtSign(op.heroVsOpp)}` : '13 cards'}</span>
            </div>
          </div>
        </div>`;

      return `
        <div class="sp-portrait-table-wrap">
          <div class="sp-portrait-felt sp-felt-tall">
            <div class="sp-portrait-inner sp-inner-samgong">
              <div class="sp-center-log">${this.roundResult ? this.roundResult.summary : 'Select a card below, then tap Front / Mid / Back to place'}</div>
              <div class="sp-hero-grid">
                ${['front', 'mid', 'back'].map(r => `
                  <div class="sp-row sp-row-compact sp-drop-row" data-ofc-row="${r}">
                    <div class="sp-row-head"><strong>${r.toUpperCase()} (${this.heroRows[r].length}/${r === 'front' ? 3 : 5})</strong><span class="muted">Tap to place</span></div>
                    <div class="sp-cards-row">${this.heroRows[r].map(c => createCardHtml(c, false, false)).join('')}</div>
                  </div>
                `).join('')}
              </div>
            </div>
            ${seatChip(this.opps[0], 'pos-left')}
            ${seatChip(this.opps[1], 'pos-right')}
          </div>
          ${!this.roundResult ? `
            <div class="sp-hand-tray">
              ${this.ofcHand.map(c => `<span data-ofc-pick="${cardKey(c)}">${createCardHtml(c, this.selectedKey === cardKey(c), false)}</span>`).join('')}
            </div>
          ` : ''}
        </div>
      `;
    }

    renderBadugiBody() {
      const heroEv = evalBadugi(this.heroHand);
      const seatChip = (op, posClass) => !op ? '' : `
        <div class="sp-tseat ${posClass} ${op.folded ? 'folded' : ''}">
          <div class="sp-tseat-box">
            <span class="monogram-sm" style="background:${op.color}">${op.avatar}</span>
            <div class="sp-tseat-info">
              <span class="sp-tseat-name">${op.name}</span>
              <span class="sp-tseat-count">${op.status || 'In'}</span>
            </div>
          </div>
          ${this.roundResult && !op.folded ? `<div class="sp-opp-reveal">${op.hand.map(c => createCardHtml(c, false, true)).join('')}</div>` : '<div class="sp-mini-backs"><span class="mini-back"></span><span class="mini-back"></span><span class="mini-back"></span><span class="mini-back"></span></div>'}
        </div>`;

      return `
        <div class="sp-portrait-table-wrap">
          <div class="sp-portrait-felt">
            <div class="sp-portrait-inner">
              <div class="sp-table-watermark">X-CLUB BADUGI</div>
              <div class="pot-pill">Pot ${this.badugiPot.toLocaleString()}</div>
              <div class="sp-rule-chip">Your Badugi: ${heroEv.name}</div>
              <div class="sp-center-log">${this.roundResult ? this.roundResult.summary : this.badugiMsg}</div>
            </div>
            ${seatChip(this.opps[1], 'pos-top')}
            ${seatChip(this.opps[0], 'pos-left')}
            ${seatChip(this.opps[2], 'pos-right')}
          </div>
          <div class="sp-hero-bottom">
            <div class="sp-hand-tray">
              ${this.heroHand.map(c => `<span data-bd-key="${cardKey(c)}">${createCardHtml(c, this.selectedSet.has(cardKey(c)), false)}</span>`).join('')}
            </div>
            <div class="sp-actions">
              ${!this.roundResult && this.badugiPhase === 'BET' ? `
                <button id="bd-fold" class="act-btn act-fold" style="padding:9px 18px;">Fold</button>
                <button id="bd-check" class="act-btn act-call" style="padding:9px 18px;">Check</button>
                <button id="bd-bet" class="act-btn act-raise" style="padding:9px 18px;">Bet ${this.config.bb * 2}</button>
              ` : ''}
              ${!this.roundResult && this.badugiPhase === 'DRAW' ? `
                <button id="bd-draw" class="btn btn-gold">Draw Selected (${this.selectedSet.size})</button>
                <button id="bd-stand" class="btn btn-emerald">Stand Pat</button>
              ` : ''}
            </div>
          </div>
        </div>
      `;
    }

    renderBig2Body() {
      const seatHtml = (op, idx, posClass) => {
        if (!op) return '';
        const isActive = this.big2ActiveSeat === idx && !this.roundResult;
        const isLast = this.lastTrickOwner === op.name;
        const lowWarn = op.hand.length <= 2 ? 'low-cards' : '';
        return `
          <div class="sp-tseat ${posClass} ${isActive ? 'active-turn' : ''} ${isLast ? 'played-last' : ''}">
            <div class="sp-tseat-box">
              <span class="monogram-sm" style="background:${op.color}">${op.avatar}</span>
              <div class="sp-tseat-info">
                <span class="sp-tseat-name">${op.name}</span>
                <span class="sp-tseat-count ${lowWarn}">${op.hand.length} cards</span>
              </div>
            </div>
            ${op.status ? `<div class="sp-seat-status ${op.status === 'PASS' ? 'is-pass' : ''}">${op.status}</div>` : ''}
            <div class="sp-mini-backs">
              ${Array.from({ length: Math.min(5, op.hand.length) }).map(() => '<span class="mini-back"></span>').join('')}
            </div>
          </div>
        `;
      };

      const heroTurn = this.big2ActiveSeat === -1 && !this.roundResult;
      return `
        <div class="sp-portrait-table-wrap">
          <div class="sp-portrait-felt">
            <div class="sp-portrait-inner">
              <div class="sp-table-watermark">X-CLUB BIG 2</div>
              <div class="sp-rule-chip">♠ &gt; ♥ &gt; ♦ &gt; ♣ · R1: 3♣ · R2+: Winner</div>
              <div class="sp-center-trick">
                ${this.lastTrickCards && this.lastTrickCards.length > 0
                  ? this.lastTrickCards.map(c => createCardHtml(c, false, false)).join('')
                  : '<span class="sp-empty-hint">Lead any valid hand</span>'}
              </div>
              <div class="sp-center-log">${this.roundResult ? this.roundResult.summary : this.big2Log}</div>
            </div>
            ${seatHtml(this.opps[1], 1, 'pos-top')}
            ${seatHtml(this.opps[0], 0, 'pos-left')}
            ${seatHtml(this.opps[2], 2, 'pos-right')}
          </div>

          <div class="sp-hero-bottom">
            <div class="sp-hero-pill ${heroTurn ? 'played-last' : ''}">
              <span class="monogram-sm" style="background:${this.user.avatarColor || '#2f5d8a'}">${this.user.avatar || 'PO'}</span>
              <strong>${this.user.name}</strong>
              <span class="sp-tseat-count">${this.heroHand.length} left</span>
              ${this.big2HeroStatus ? `<span class="mini-tag">${this.big2HeroStatus}</span>` : ''}
            </div>
            <div class="sp-fan-hand">
              ${this.heroHand.map(c => `<span class="sp-fan-slot" data-b2-key="${cardKey(c)}">${createCardHtml(c, this.selectedSet.has(cardKey(c)), false)}</span>`).join('')}
            </div>
            <div class="sp-actions">
              ${!this.roundResult ? `
                <button id="b2-play" class="btn btn-emerald" ${!heroTurn ? 'disabled' : ''}>Play (${this.selectedSet.size})</button>
                <button id="b2-pass" class="btn btn-secondary" ${!heroTurn || !this.lastTrick ? 'disabled' : ''}>Pass</button>
              ` : ''}
            </div>
          </div>
        </div>
      `;
    }

    bindBodyEvents() {
      this.el.querySelectorAll('[data-sg-key]').forEach(n => {
        n.onclick = () => this.clickSamgongCard(n.dataset.sgRow, n.dataset.sgKey);
      });
      const sgCmp = this.el.querySelector('#sg-compare');
      if (sgCmp) sgCmp.onclick = () => this.compareSamgong();

      this.el.querySelectorAll('[data-ofc-pick]').forEach(n => {
        n.onclick = () => { this.selectedKey = n.dataset.ofcPick; this.render(); };
      });
      this.el.querySelectorAll('[data-ofc-row]').forEach(n => {
        n.onclick = () => this.placeOFCCard(n.dataset.ofcRow);
      });

      this.el.querySelectorAll('[data-bd-key]').forEach(n => {
        n.onclick = () => {
          if (this.badugiPhase !== 'DRAW') return;
          const k = n.dataset.bdKey;
          if (this.selectedSet.has(k)) this.selectedSet.delete(k); else this.selectedSet.add(k);
          this.render();
        };
      });
      const bdFold = this.el.querySelector('#bd-fold');
      if (bdFold) bdFold.onclick = () => this.badugiBetAction('fold');
      const bdCheck = this.el.querySelector('#bd-check');
      if (bdCheck) bdCheck.onclick = () => this.badugiBetAction('check');
      const bdBet = this.el.querySelector('#bd-bet');
      if (bdBet) bdBet.onclick = () => this.badugiBetAction('bet');
      const bdDraw = this.el.querySelector('#bd-draw');
      if (bdDraw) bdDraw.onclick = () => this.doBadugiDraw(false);
      const bdStand = this.el.querySelector('#bd-stand');
      if (bdStand) bdStand.onclick = () => this.doBadugiDraw(true);

      this.el.querySelectorAll('[data-b2-key]').forEach(n => {
        n.onclick = () => {
          if (this.big2ActiveSeat !== -1) return;
          const k = n.dataset.b2Key;
          if (this.selectedSet.has(k)) this.selectedSet.delete(k); else this.selectedSet.add(k);
          this.render();
        };
      });
      const b2Play = this.el.querySelector('#b2-play');
      if (b2Play) b2Play.onclick = () => this.playBig2Hero();
      const b2Pass = this.el.querySelector('#b2-pass');
      if (b2Pass) b2Pass.onclick = () => this.passBig2Hero();
    }
  }

  function fmtSign(n) { return `${n >= 0 ? '+' : ''}${n}`; }

  global.SpecialtyGameController = SpecialtyGameController;
})(window);
