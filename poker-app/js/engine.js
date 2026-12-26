/**
 * Multi-Variant Poker Engine (NLH / PLO4 / 6+ Short Deck)
 * Features: Smart AI Bots, Side Pots, Bomb Pot, Run It Twice, Rabbit Hunt,
 *           Straddle, Rake & Jackpot Pool, Live HUD Stats Tracking
 */
(function (global) {
  const SUITS = ['s', 'h', 'd', 'c'];
  const BOT_POOL = [
    { name: 'Somchai_Pro', avatar: 'SP', color: '#2c7a57', style: 'tight' },
    { name: 'NongPloy99', avatar: 'NP', color: '#6b4c7a', style: 'balanced' },
    { name: 'Shark_BKK', avatar: 'SB', color: '#3d6e78', style: 'aggressive' },
    { name: 'KengAllIn', avatar: 'KA', color: '#8c3d46', style: 'loose' },
    { name: 'LuckyPanda', avatar: 'LP', color: '#4f5d75', style: 'balanced' },
    { name: 'AceHunter', avatar: 'AH', color: '#8a6232', style: 'tight' },
    { name: 'RiverTiger', avatar: 'RT', color: '#735a43', style: 'aggressive' },
    { name: 'RoyalKing', avatar: 'RK', color: '#2f5d8a', style: 'balanced' }
  ];
  const TURN_SECONDS = 15;

  function createDeck(variant = 'NLH') {
    const deck = [];
    const minRank = variant === 'SHORT' ? 6 : 2;
    for (const suit of SUITS) {
      for (let rank = minRank; rank <= 14; rank++) {
        deck.push({ rank, suit });
      }
    }
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    return deck;
  }

  class PokerTableEngine {
    constructor(clubId, tableConfig, userProfile, initialBuyIn, onUpdate) {
      this.clubId = clubId;
      this.config = tableConfig;
      this.variant = tableConfig.variant || 'NLH'; // NLH | PLO4 | SHORT | AOF | MTT
      this.maxSeats = tableConfig.maxSeats || 6;
      this.onUpdate = onUpdate;

      // MTT Tournament state
      this.mttLevels = [
        { level: 1, sb: 15, bb: 30 },
        { level: 2, sb: 25, bb: 50 },
        { level: 3, sb: 50, bb: 100 },
        { level: 4, sb: 100, bb: 200 },
        { level: 5, sb: 200, bb: 400 },
        { level: 6, sb: 400, bb: 800 }
      ];
      this.mttLevelIdx = 0;
      this.mttPrizePool = this.variant === 'MTT' ? initialBuyIn * this.maxSeats : 0;
      this.mttFinished = false;
      this.mttPlace = 0;
      this.mttPrizeAwarded = 0;

      this.seats = new Array(this.maxSeats).fill(null);
      this.dealerSeat = -1;
      this.sbSeat = -1;
      this.bbSeat = -1;
      this.turnSeat = -1;

      this.stage = 'WAITING';
      this.deck = [];
      this.communityCards = [];
      this.secondBoard = [];
      this.rabbitCards = [];
      this.isBombPotHand = false;
      this.forceBombPotNext = !!tableConfig.bombPot;
      this.runItTwiceEnabled = false;
      this.straddleNext = false;

      this.pot = 0;
      this.currentBet = 0;
      this.minRaise = this.config.bb;
      this.handNumber = 0;
      this.winners = [];
      this.winningCardKeys = [];
      this.history = [];
      this.handLog = [];
      this.handFrames = [];
      this.bannerText = '';
      this.lastHandRake = 0;
      this.heroStartStack = initialBuyIn;

      this.turnDeadline = 0;
      this.turnDuration = TURN_SECONDS;
      this.timeBankCount = 3;
      this._turnTimeoutId = null;

      this._timers = [];
      this._destroyed = false;

      this.seats[0] = {
        id: 'HERO',
        name: userProfile.name,
        avatar: userProfile.avatar || 'PO',
        avatarColor: userProfile.avatarColor || '#2f5d8a',
        style: 'human',
        isHuman: true,
        chips: this.variant === 'MTT' ? 1500 : initialBuyIn,
        cards: [],
        bet: 0,
        totalBet: 0,
        folded: false,
        allIn: false,
        acted: false,
        lastAction: '',
        sitOut: false,
        vpipThisHand: false,
        pfrThisHand: false,
        streak: 0,       // +N = win streak, -N = loss streak
        aura: 'none'     // 'none' | 'ice' | 'fire' | 'legend'
      };

      const botSlots = this.getBotSeatIndices(Math.min(tableConfig.botCount || 5, this.maxSeats - 1));
      const shuffledBots = [...BOT_POOL].sort(() => Math.random() - 0.5);
      botSlots.forEach((seatIdx, i) => {
        const bot = shuffledBots[i % shuffledBots.length];
        const stack = this.variant === 'MTT'
          ? 1500
          : Math.round(
              (tableConfig.minBuyIn + Math.random() * (tableConfig.maxBuyIn - tableConfig.minBuyIn) * 0.65) /
                tableConfig.bb
            ) * tableConfig.bb;
        this.seats[seatIdx] = {
          id: `BOT_${seatIdx}`,
          name: bot.name,
          avatar: bot.avatar,
          avatarColor: bot.color || '#3d4a5e',
          style: bot.style,
          isHuman: false,
          chips: Math.max(tableConfig.minBuyIn, stack),
          cards: [],
          bet: 0,
          totalBet: 0,
          folded: false,
          allIn: false,
          acted: false,
          lastAction: '',
          sitOut: false,
          vpipThisHand: false,
          pfrThisHand: false,
          streak: 0,
          aura: 'none'
        };
      });
    }

    getBotSeatIndices(count) {
      if (this.maxSeats === 6) return [1, 2, 3, 4, 5].slice(0, count);
      return [1, 3, 5, 7, 2, 4, 6, 8].slice(0, count);
    }

    schedule(fn, ms) {
      if (this._destroyed) return;
      const id = setTimeout(() => {
        if (!this._destroyed) fn();
      }, ms);
      this._timers.push(id);
    }

    clearTurnTimer() {
      if (this._turnTimeoutId) {
        clearTimeout(this._turnTimeoutId);
        this._turnTimeoutId = null;
      }
      this.turnDeadline = 0;
    }

    startTurnTimer(durationSec = TURN_SECONDS) {
      this.clearTurnTimer();
      this.turnDuration = durationSec;
      this.turnDeadline = Date.now() + durationSec * 1000;
      const expectedSeat = this.turnSeat;
      const expectedHand = this.handNumber;
      this._turnTimeoutId = setTimeout(() => {
        if (this._destroyed || this.turnSeat !== expectedSeat || this.handNumber !== expectedHand) return;
        const p = this.seats[expectedSeat];
        if (!p || p.folded || p.allIn) return;
        const toCall = Math.max(0, this.currentBet - p.bet);
        this.applyAction(expectedSeat, toCall === 0 ? 'check' : 'fold');
      }, durationSec * 1000);
    }

    useTimeBank() {
      if (this.turnSeat !== 0 || this.timeBankCount <= 0 || this.stage === 'SHOWDOWN') return false;
      this.timeBankCount--;
      const remaining = Math.max(0, Math.ceil((this.turnDeadline - Date.now()) / 1000));
      this.startTurnTimer(remaining + 15);
      global.PokerAudio.chip();
      this.emit();
      return true;
    }

    captureFrame(label) {
      this.handFrames.push({
        label,
        stage: this.stage,
        pot: this.pot,
        communityCards: this.communityCards.map(c => ({ ...c })),
        seats: this.seats.filter(Boolean).map(s => ({
          name: s.name,
          avatar: s.avatar,
          avatarColor: s.avatarColor,
          chips: s.chips,
          bet: s.bet,
          folded: s.folded,
          lastAction: s.lastAction,
          cards: s.cards.map(c => ({ ...c }))
        }))
      });
    }

    destroy() {
      this._destroyed = true;
      this.clearTurnTimer();
      this._timers.forEach(clearTimeout);
      this._timers = [];
    }

    emit() {
      if (this._destroyed) return;
      this.onUpdate(this.getSnapshot());
    }

    toggleBombPotNext() {
      this.forceBombPotNext = !this.forceBombPotNext;
      this.emit();
    }

    toggleRunItTwice() {
      this.runItTwiceEnabled = !this.runItTwiceEnabled;
      this.emit();
    }

    toggleStraddle() {
      this.straddleNext = !this.straddleNext;
      this.emit();
    }

    rabbitHunt() {
      if (this.stage !== 'SHOWDOWN') return [];
      if (this.communityCards.length >= 5) return [];
      if (this.rabbitCards.length > 0) return this.rabbitCards;
      const need = 5 - this.communityCards.length;
      const tempDeck = [...this.deck];
      this.rabbitCards = [];
      for (let i = 0; i < need && tempDeck.length > 0; i++) {
        this.rabbitCards.push(tempDeck.pop());
      }
      this.emit();
      return this.rabbitCards;
    }

    getSnapshot() {
      const hero = this.seats[0];
      let heroHandName = '';
      if (hero && !hero.folded && hero.cards.length >= 2) {
        const res = global.PokerEvaluator.evaluateHand(hero.cards, this.communityCards, this.variant);
        heroHandName = res.name;
      }

      const club = global.ClubStore.getActiveClub();
      return {
        config: this.config,
        variant: this.variant,
        maxSeats: this.maxSeats,
        stage: this.stage,
        handNumber: this.handNumber,
        dealerSeat: this.dealerSeat,
        sbSeat: this.sbSeat,
        bbSeat: this.bbSeat,
        turnSeat: this.turnSeat,
        communityCards: this.communityCards,
        secondBoard: this.secondBoard,
        rabbitCards: this.rabbitCards,
        isBombPotHand: this.isBombPotHand,
        forceBombPotNext: this.forceBombPotNext,
        runItTwiceEnabled: this.runItTwiceEnabled,
        straddleNext: this.straddleNext,
        pot: this.pot,
        currentBet: this.currentBet,
        minRaise: this.minRaise,
        lastHandRake: this.lastHandRake,
        jackpotPool: club ? club.jackpotPool : 0,
        mttLevel: this.variant === 'MTT' ? this.mttLevels[this.mttLevelIdx] : null,
        mttPrizePool: this.mttPrizePool,
        mttRemaining: this.variant === 'MTT' ? this.seats.filter(s => s && s.chips > 0).length : 0,
        mttFinished: this.mttFinished,
        mttPlace: this.mttPlace,
        mttPrizeAwarded: this.mttPrizeAwarded,
        winners: this.winners,
        winningCardKeys: this.winningCardKeys,
        turnDeadline: this.turnDeadline,
        turnDuration: this.turnDuration,
        timeBankCount: this.timeBankCount,
        bannerText: this.bannerText,
        heroHandName,
        canRabbitHunt: this.stage === 'SHOWDOWN' && this.communityCards.length < 5 && this.rabbitCards.length === 0,
        history: this.history.slice(0, 25),
        seats: this.seats.map((s, idx) => {
          if (!s) return null;
          const revealCards =
            s.isHuman ||
            (this.stage === 'SHOWDOWN' && !s.folded && this.winners.length > 0 && this.activeNotFoldedCount() > 1);
          const hud = global.ClubStore.getHudStats(s.name);
          return {
            seatIdx: idx,
            id: s.id,
            name: s.name,
            avatar: s.avatar,
            avatarColor: s.avatarColor || '#3d4a5e',
            style: s.style,
            isHuman: s.isHuman,
            chips: s.chips,
            bet: s.bet,
            folded: s.folded,
            allIn: s.allIn,
            lastAction: s.lastAction,
            sitOut: s.sitOut,
            hasCards: s.cards.length > 0,
            cards: revealCards ? s.cards : [],
            streak: s.streak || 0,
            aura: s.aura || 'none'
          };
        })
      };
    }

    activeNotFoldedCount() {
      return this.seats.filter(s => s && s.cards.length > 0 && !s.folded).length;
    }

    nextOccupiedSeat(fromIdx, predicate) {
      for (let offset = 1; offset <= this.maxSeats; offset++) {
        const idx = (fromIdx + offset) % this.maxSeats;
        const p = this.seats[idx];
        if (p && predicate(p, idx)) return idx;
      }
      return -1;
    }

    start() {
      this.startNewHand();
    }

    getCashoutAmount() {
      if (this.variant === 'MTT') {
        // Prevent tournament-chip exploit: only pay out earned prize pool!
        return this.mttPrizeAwarded || 0;
      }
      const hero = this.seats[0];
      return hero && hero.chips > 0 ? hero.chips : 0;
    }

    rebuyHero(amount) {
      if (this.variant === 'MTT' || this.variant === 'AOF') return;
      const hero = this.seats[0];
      if (!hero) return;
      hero.chips += amount;
      hero.sitOut = false;
      this.heroStartStack += amount;
      this.emit();
      if (this.stage === 'WAITING') this.startNewHand();
    }

    startNewHand() {
      if (this._destroyed) return;

      if (this.variant === 'MTT') {
        const alive = this.seats.filter(s => s && s.chips > 0);
        const hero = this.seats[0];
        // Check if Hero busted out!
        if (hero && hero.chips <= 0) {
          this.mttFinished = true;
          this.mttPlace = alive.length + 1;
          if (this.mttPlace === 2) {
            this.mttPrizeAwarded = Math.round(this.mttPrizePool * 0.35);
            this.bannerText = `Runner-Up (2nd Place)! Prize +${this.mttPrizeAwarded.toLocaleString()} chips`;
          } else {
            this.mttPrizeAwarded = 0;
            this.bannerText = `Eliminated in #${this.mttPlace} place — Click Leave to return to Lobby`;
          }
          this.stage = 'SHOWDOWN';
          this.emit();
          return;
        }
        if (alive.length <= 1) {
          this.mttFinished = true;
          const winner = alive[0];
          if (winner && winner.isHuman) {
            this.mttPlace = 1;
            this.mttPrizeAwarded = Math.round(this.mttPrizePool * 0.65);
            this.bannerText = `Tournament Champion (1st)! Prize +${this.mttPrizeAwarded.toLocaleString()} chips`;
          } else {
            this.mttPlace = this.mttPlace || 2;
            this.bannerText = `MTT Finished — ${winner ? winner.name : 'Bot'} won the tournament`;
          }
          this.stage = 'SHOWDOWN';
          this.emit();
          return;
        }
        // Escalate blinds every 2 hands in fast demo MTT
        if (this.handNumber > 0 && this.handNumber % 2 === 0 && this.mttLevelIdx < this.mttLevels.length - 1) {
          this.mttLevelIdx++;
          const lv = this.mttLevels[this.mttLevelIdx];
          this.config = { ...this.config, sb: lv.sb, bb: lv.bb };
        }
      } else {
        this.seats.forEach(s => {
          if (s && !s.isHuman && s.chips < this.config.bb * 2) {
            s.chips = this.config.minBuyIn * 2;
          }
        });
      }

      const eligible = this.seats.filter(s => s && !s.sitOut && s.chips > 0);
      if (eligible.length < 2) {
        this.stage = 'WAITING';
        this.bannerText = 'Waiting for players with chips...';
        this.emit();
        return;
      }

      this.handNumber++;
      this.heroStartStack = this.seats[0] ? this.seats[0].chips : 0;
      this.deck = createDeck(this.variant);
      this.communityCards = [];
      this.secondBoard = [];
      this.rabbitCards = [];
      this.pot = 0;
      this.lastHandRake = 0;
      this.winners = [];
      this.winningCardKeys = [];
      this.handFrames = [];
      this.bannerText = '';
      this.clearTurnTimer();
      this.isBombPotHand = this.forceBombPotNext;
      this.forceBombPotNext = !!this.config.bombPot && this.handNumber % 4 === 0;

      const holeCount = this.variant === 'PLO4' ? 4 : 2;
      this.handLog = [
        `--- Hand #${this.handNumber} [${this.variant}] (${this.config.sb}/${this.config.bb})${this.isBombPotHand ? ' [BOMB POT]' : ''} ---`
      ];

      for (const s of this.seats) {
        if (!s) continue;
        s.cards = [];
        s.bet = 0;
        s.totalBet = 0;
        s.folded = s.sitOut || s.chips <= 0;
        s.allIn = false;
        s.acted = false;
        s.lastAction = '';
        s.vpipThisHand = false;
        s.pfrThisHand = false;
        if (!s.folded) {
          global.ClubStore.recordHudEvent(s.name, { handDealt: true });
        }
      }

      for (const s of this.seats) {
        if (s && !s.folded) {
          for (let c = 0; c < holeCount; c++) {
            s.cards.push(this.deck.pop());
          }
        }
      }

      this.dealerSeat = this.nextOccupiedSeat(this.dealerSeat === -1 ? 0 : this.dealerSeat, p => !p.folded);

      if (this.isBombPotHand) {
        // Everyone posts 2× BB ante and jump straight to FLOP
        const ante = this.config.bb * 2;
        this.seats.forEach((s, idx) => {
          if (s && !s.folded) {
            this.postForced(idx, ante, 'Bomb');
          }
        });
        this.sbSeat = this.dealerSeat;
        this.bbSeat = this.dealerSeat;
        this.stage = 'FLOP';
        this.communityCards.push(this.deck.pop(), this.deck.pop(), this.deck.pop());
        this.seats.forEach(s => { if (s) { s.bet = 0; s.acted = false; } });
        this.currentBet = 0;
        this.minRaise = this.config.bb;
        this.bannerText = 'BOMB POT — Straight to Flop!';
        global.PokerAudio.allin();
        this.turnSeat = this.nextOccupiedSeat(this.dealerSeat, p => !p.folded && !p.allIn);
        this.emit();
        this.schedule(() => {
          if (this.stage === 'FLOP') {
            this.bannerText = '';
            this.processTurn();
          }
        }, 900);
        return;
      }

      this.stage = 'PREFLOP';

      if (this.variant === 'SHORT') {
        // 6+ Short Deck: everyone posts 1 SB ante
        this.seats.forEach((s, idx) => {
          if (s && !s.folded) this.postForced(idx, this.config.sb, 'Ante');
        });
        this.seats.forEach(s => { if (s) s.bet = 0; });
      }

      if (eligible.length === 2) {
        this.sbSeat = this.dealerSeat;
        this.bbSeat = this.nextOccupiedSeat(this.sbSeat, p => !p.folded);
      } else {
        this.sbSeat = this.nextOccupiedSeat(this.dealerSeat, p => !p.folded);
        this.bbSeat = this.nextOccupiedSeat(this.sbSeat, p => !p.folded);
      }

      this.postForced(this.sbSeat, this.config.sb, 'SB');
      this.postForced(this.bbSeat, this.config.bb, 'BB');

      this.currentBet = Math.max(this.seats[this.sbSeat].bet, this.seats[this.bbSeat].bet);
      this.minRaise = this.config.bb;

      let firstToAct = this.nextOccupiedSeat(this.bbSeat, p => !p.folded && !p.allIn);

      // Optional Straddle by Hero if Hero is first to act
      if (this.straddleNext && firstToAct === 0 && this.seats[0].chips >= this.config.bb * 2) {
        this.postForced(0, this.config.bb * 2, 'STR');
        this.currentBet = this.config.bb * 2;
        this.minRaise = this.config.bb * 2;
        this.straddleNext = false;
        firstToAct = this.nextOccupiedSeat(0, p => !p.folded && !p.allIn);
      }

      global.PokerAudio.deal();
      this.turnSeat = firstToAct;
      this.captureFrame('Cards dealt (Pre-flop)');
      this.emit();
      this.processTurn();
    }

    postForced(seatIdx, amount, label) {
      const p = this.seats[seatIdx];
      const posted = Math.min(p.chips, amount);
      p.chips -= posted;
      p.bet += posted;
      p.totalBet += posted;
      this.pot += posted;
      if (p.chips === 0) p.allIn = true;
      p.lastAction = `${label} ${posted}`;
      this.handLog.push(`${p.name} posts ${label} ${posted}`);
    }

    processTurn() {
      if (this._destroyed) return;
      const remaining = this.seats.filter(s => s && s.cards.length > 0 && !s.folded);
      if (remaining.length === 1) {
        this.finishSingleWinner(remaining[0]);
        return;
      }
      if (this.isBettingRoundComplete()) {
        this.advanceStreet();
        return;
      }
      const currentPlayer = this.seats[this.turnSeat];
      if (!currentPlayer || currentPlayer.folded || currentPlayer.allIn) {
        this.advanceTurnSeat();
        return;
      }
      if (currentPlayer.isHuman) {
        this.startTurnTimer(TURN_SECONDS);
        global.PokerAudio.turnAlert();
        this.emit();
      } else {
        this.clearTurnTimer();
        const delay = 520 + Math.random() * 580;
        this.schedule(() => this.executeBotTurn(this.turnSeat), delay);
      }
    }

    isBettingRoundComplete() {
      const contenders = this.seats.filter(s => s && s.cards.length > 0 && !s.folded);
      const canAct = contenders.filter(s => !s.allIn);
      return canAct.every(s => s.acted && s.bet === this.currentBet);
    }

    advanceTurnSeat() {
      this.turnSeat = this.nextOccupiedSeat(this.turnSeat, p => p.cards.length > 0 && !p.folded && !p.allIn);
      this.emit();
      this.processTurn();
    }

    getPotLimitMax(player) {
      const toCall = Math.max(0, this.currentBet - player.bet);
      const potAfterCall = this.pot + toCall;
      const maxRaiseTotal = this.currentBet + potAfterCall;
      return Math.min(player.bet + player.chips, maxRaiseTotal);
    }

    applyAction(seatIdx, action, raiseTotal = 0) {
      if (this._destroyed || seatIdx !== this.turnSeat) return;
      const p = this.seats[seatIdx];
      if (!p || p.folded || p.allIn) return;
      if (p.isHuman) this.clearTurnTimer();

      const toCall = Math.max(0, this.currentBet - p.bet);

      if (action === 'fold') {
        p.folded = true;
        p.acted = true;
        p.lastAction = 'Fold';
        this.handLog.push(`${p.name} folds`);
        global.PokerAudio.fold();
      } else if (action === 'check') {
        if (toCall > 0) return;
        p.acted = true;
        p.lastAction = 'Check';
        this.handLog.push(`${p.name} checks`);
        global.PokerAudio.check();
      } else if (action === 'call') {
        const pay = Math.min(p.chips, toCall);
        p.chips -= pay;
        p.bet += pay;
        p.totalBet += pay;
        this.pot += pay;
        p.acted = true;
        if (this.stage === 'PREFLOP' && pay > 0 && !p.vpipThisHand) {
          p.vpipThisHand = true;
          global.ClubStore.recordHudEvent(p.name, { vpip: true });
        }
        if (p.chips === 0) {
          p.allIn = true;
          p.lastAction = `All-In ${p.bet}`;
          global.PokerAudio.allin();
        } else {
          p.lastAction = pay === 0 ? 'Check' : `Call ${pay}`;
          global.PokerAudio.chip();
        }
        this.handLog.push(`${p.name} ${pay === 0 ? 'checks' : 'calls ' + pay}`);
      } else if (action === 'raise' || action === 'bet' || action === 'allin') {
        let maxAllowed = p.bet + p.chips;
        if (this.variant === 'PLO4') {
          maxAllowed = this.getPotLimitMax(p);
        }
        let targetBet = Math.round(raiseTotal);
        if (action === 'allin') targetBet = maxAllowed;
        targetBet = Math.min(maxAllowed, Math.max(targetBet, this.currentBet + this.minRaise));
        if (targetBet >= p.bet + p.chips) targetBet = p.bet + p.chips;

        const added = Math.max(0, targetBet - p.bet);
        p.chips -= added;
        p.bet += added;
        p.totalBet += added;
        this.pot += added;
        p.acted = true;

        if (this.stage === 'PREFLOP') {
          if (!p.vpipThisHand) { p.vpipThisHand = true; global.ClubStore.recordHudEvent(p.name, { vpip: true }); }
          if (!p.pfrThisHand && p.bet > this.currentBet) { p.pfrThisHand = true; global.ClubStore.recordHudEvent(p.name, { pfr: true }); }
        }

        if (p.bet > this.currentBet) {
          const raiseDiff = p.bet - this.currentBet;
          if (raiseDiff >= this.minRaise) this.minRaise = raiseDiff;
          const wasZero = this.currentBet === 0;
          this.currentBet = p.bet;
          this.seats.forEach((other, i) => {
            if (other && i !== seatIdx && !other.folded && !other.allIn) other.acted = false;
          });
          if (p.chips === 0) {
            p.allIn = true;
            p.lastAction = `All-In ${p.bet}`;
            this.handLog.push(`${p.name} goes All-In (${p.bet})`);
            global.PokerAudio.allin();
          } else {
            p.lastAction = `${wasZero ? 'Bet' : 'Raise'} ${p.bet}`;
            this.handLog.push(`${p.name} ${wasZero ? 'bets' : 'raises to'} ${p.bet}`);
            global.PokerAudio.chip();
          }
        } else {
          if (p.chips === 0) p.allIn = true;
          p.lastAction = p.allIn ? `All-In ${p.bet}` : `Call ${added}`;
          global.PokerAudio.chip();
        }
      }

      this.captureFrame(`${p.name}: ${p.lastAction}`);
      this.emit();

      const remaining = this.seats.filter(s => s && s.cards.length > 0 && !s.folded);
      if (remaining.length === 1) {
        this.finishSingleWinner(remaining[0]);
        return;
      }

      if (this.isBettingRoundComplete()) {
        this.schedule(() => this.advanceStreet(), 420);
      } else {
        this.advanceTurnSeat();
      }
    }

    advanceStreet() {
      if (this._destroyed) return;

      for (const s of this.seats) {
        if (!s) continue;
        s.bet = 0;
        s.acted = false;
        if (!s.folded && !s.allIn) s.lastAction = '';
      }
      this.currentBet = 0;
      this.minRaise = this.config.bb;

      if (this.stage === 'PREFLOP') {
        this.stage = 'FLOP';
        this.communityCards.push(this.deck.pop(), this.deck.pop(), this.deck.pop());
        this.captureFrame('Flop dealt');
        global.PokerAudio.deal();
      } else if (this.stage === 'FLOP') {
        this.stage = 'TURN';
        this.communityCards.push(this.deck.pop());
        this.captureFrame('Turn dealt');
        global.PokerAudio.deal();
      } else if (this.stage === 'TURN') {
        this.stage = 'RIVER';
        this.communityCards.push(this.deck.pop());
        this.captureFrame('River dealt');
        global.PokerAudio.deal();
      } else if (this.stage === 'RIVER') {
        this.resolveShowdown();
        return;
      }

      const canBet = this.seats.filter(s => s && s.cards.length > 0 && !s.folded && !s.allIn);
      if (canBet.length <= 1) {
        // Trigger Run It Twice if enabled and board < 5
        if (this.runItTwiceEnabled && this.secondBoard.length === 0 && this.communityCards.length < 5) {
          const already = [...this.communityCards];
          const need = 5 - already.length;
          this.secondBoard = [...already];
          for (let i = 0; i < need; i++) {
            this.communityCards.push(this.deck.pop());
          }
          for (let i = 0; i < need; i++) {
            this.secondBoard.push(this.deck.pop());
          }
          this.turnSeat = -1;
          this.emit();
          this.schedule(() => this.resolveShowdown(), 1200);
          return;
        }
        this.turnSeat = -1;
        this.emit();
        this.schedule(() => this.advanceStreet(), 820);
        return;
      }

      this.turnSeat = this.nextOccupiedSeat(this.dealerSeat, p => p.cards.length > 0 && !p.folded && !p.allIn);
      this.emit();
      this.processTurn();
    }

    collectRake(isPostFlop) {
      if (!isPostFlop) return { netPot: this.pot, rake: 0, jpSlice: 0 };
      const pct = (this.config.rakePct || 5) / 100;
      const cap = (this.config.rakeCapBB || 3) * this.config.bb;
      const rake = Math.min(cap, Math.floor(this.pot * pct));
      const jpSlice = Math.min(this.config.bb, Math.floor(rake * 0.2));
      this.lastHandRake = rake;
      return { netPot: this.pot - rake, rake, jpSlice };
    }

    updateStreaks(winnerIdSet, monsterHandWinnerIds = new Set()) {
      this.seats.forEach(s => {
        if (!s || s.cards.length === 0) return;
        if (winnerIdSet.has(s.id)) {
          s.streak = s.streak >= 0 ? s.streak + 1 : 1;
          if (monsterHandWinnerIds.has(s.id) || s.streak >= 3) s.aura = 'legend';
          else if (s.streak === 2) s.aura = 'fire';
          else s.aura = 'none';
        } else if (s.totalBet > 0) {
          s.streak = s.streak <= 0 ? s.streak - 1 : -1;
          if (s.streak <= -2) s.aura = 'ice';
          else s.aura = 'none';
        }
      });
    }

    finishSingleWinner(winner) {
      this.stage = 'SHOWDOWN';
      this.turnSeat = -1;
      this.clearTurnTimer();
      const { netPot, rake, jpSlice } = this.collectRake(this.communityCards.length >= 3);
      winner.chips += netPot;
      global.ClubStore.recordHudEvent(winner.name, { won: true });
      this.updateStreaks(new Set([winner.id]));

      const heroNet = this.seats[0] ? this.seats[0].chips - this.heroStartStack : 0;
      global.ClubStore.recordHandEconomics(this.clubId, { rakeAmount: rake, jackpotContribution: jpSlice, heroNet });

      this.winners = [{ id: winner.id, name: winner.name, amount: netPot, handName: 'Opponents Folded' }];
      this.winningCardKeys = [];
      this.bannerText = `${winner.name} wins ${netPot.toLocaleString()}${rake > 0 ? ` (Rake: ${rake})` : ''}`;
      this.handLog.push(`${winner.name} wins ${netPot} (uncontested${rake > 0 ? `, rake ${rake}` : ''})`);
      this.captureFrame(this.bannerText);
      this.pushHistory(this.bannerText);
      global.PokerAudio.win();
      this.emit();

      this.schedule(() => this.startNewHand(), 3400);
    }

    resolveShowdown() {
      this.stage = 'SHOWDOWN';
      this.turnSeat = -1;
      this.clearTurnTimer();
      this.winningCardKeys = [];

      const { netPot, rake, jpSlice } = this.collectRake(true);
      const scale = this.pot > 0 ? netPot / this.pot : 1;

      const boards = this.secondBoard.length === 5 ? [this.communityCards, this.secondBoard] : [this.communityCards];
      const winMap = new Map();
      const monsterWinnerIds = new Set();
      let jackpotWon = 0;

      boards.forEach((board, boardIdx) => {
        const contributors = this.seats
          .filter(s => s && s.totalBet > 0)
          .map(s => ({ player: s, remaining: s.totalBet, eligible: !s.folded }));

        while (contributors.some(c => c.remaining > 0)) {
          const minLevel = Math.min(...contributors.filter(c => c.remaining > 0).map(c => c.remaining));
          let potAmount = 0;
          const eligiblePlayers = [];
          for (const c of contributors) {
            if (c.remaining > 0) {
              const take = Math.min(c.remaining, minLevel);
              potAmount += take;
              c.remaining -= take;
              if (c.eligible) eligiblePlayers.push(c.player);
            }
          }
          if (potAmount <= 0 || eligiblePlayers.length === 0) continue;

          const scaledPot = Math.floor((potAmount * scale) / boards.length);
          let bestScore = -1;
          let potWinners = [];
          let bestHandName = '';
          let bestCat = 0;
          let bestCards = [];

          for (const p of eligiblePlayers) {
            const evalRes = global.PokerEvaluator.evaluateHand(p.cards, board, this.variant);
            if (evalRes.score > bestScore) {
              bestScore = evalRes.score;
              potWinners = [p];
              bestHandName = evalRes.name;
              bestCat = evalRes.category;
              bestCards = evalRes.cards || [];
            } else if (evalRes.score === bestScore) {
              potWinners.push(p);
            }
          }
          if (boardIdx === 0 && bestCards.length > 0) {
            bestCards.forEach(c => {
              const key = `${c.rank}${c.suit}`;
              if (!this.winningCardKeys.includes(key)) this.winningCardKeys.push(key);
            });
          }

          const share = Math.floor(scaledPot / potWinners.length);
          let rem = scaledPot - share * potWinners.length;

          for (const w of potWinners) {
            const won = share + (rem > 0 ? 1 : 0);
            if (rem > 0) rem--;
            w.chips += won;
            const prev = winMap.get(w.id) || { id: w.id, name: w.name, amount: 0, handName: bestHandName };
            prev.amount += won;
            if (boards.length === 2) prev.handName = `RIT: ${bestHandName}`;
            winMap.set(w.id, prev);

            if (boardIdx === 0 && bestCat >= 6) {
              monsterWinnerIds.add(w.id);
            }
            // Royal Flush / Straight Flush / Quads Jackpot Bonus!
            if (boardIdx === 0 && bestCat >= 7 && jackpotWon === 0) {
              const club = global.ClubStore.getActiveClub();
              if (club && club.jackpotPool >= 500) {
                const jpPct = bestCat === 9 ? 1.0 : bestCat === 8 ? 0.5 : 0.2;
                jackpotWon = Math.floor(club.jackpotPool * jpPct);
                w.chips += jackpotWon;
                this.handLog.push(`JACKPOT! ${w.name} hits ${bestHandName} & wins +${jackpotWon}!`);
              }
            }
          }
        }
      });

      this.winners = [...winMap.values()];
      this.winners.forEach(w => global.ClubStore.recordHudEvent(w.name, { won: true }));
      this.updateStreaks(new Set(this.winners.map(w => w.id)), monsterWinnerIds);

      const heroNet = this.seats[0] ? this.seats[0].chips - this.heroStartStack : 0;
      global.ClubStore.recordHandEconomics(this.clubId, { rakeAmount: rake, jackpotContribution: jpSlice, jackpotWon, heroNet });

      this.bannerText = this.winners
        .map(w => `${w.name} wins ${w.amount.toLocaleString()} (${w.handName})`)
        .join(' • ') + (jackpotWon > 0 ? ` 🎉 JP +${jackpotWon.toLocaleString()}` : '');

      this.winners.forEach(w => this.handLog.push(`${w.name} wins ${w.amount} with ${w.handName}`));
      this.captureFrame(this.bannerText);
      this.pushHistory(this.bannerText);
      global.PokerAudio.win();
      this.emit();

      this.schedule(() => this.startNewHand(), 4200);
    }

    pushHistory(summary) {
      this.history.unshift({
        handNumber: this.handNumber,
        variant: this.variant,
        summary,
        log: [...this.handLog],
        frames: [...this.handFrames]
      });
      if (this.history.length > 30) this.history.pop();
    }

    executeBotTurn(seatIdx) {
      if (this._destroyed || seatIdx !== this.turnSeat) return;
      const bot = this.seats[seatIdx];
      if (!bot || bot.folded || bot.allIn) return;

      const toCall = Math.max(0, this.currentBet - bot.bet);
      const style = bot.style || 'balanced';
      const aggression = style === 'aggressive' ? 0.28 : style === 'loose' ? 0.18 : style === 'tight' ? 0.08 : 0.15;
      const looseness = style === 'loose' ? 0.14 : style === 'tight' ? -0.10 : 0;

      let strength = 0.5;
      if (this.stage === 'PREFLOP') {
        strength = global.PokerEvaluator.preflopStrength(bot.cards, this.variant);
      } else {
        const evalRes = global.PokerEvaluator.evaluateHand(bot.cards, this.communityCards, this.variant);
        strength = Math.min(1.0, 0.22 + evalRes.category * 0.13);
      }

      const eff = strength + looseness + (Math.random() * 0.16 - 0.08);
      const potOdds = toCall > 0 ? toCall / (this.pot + toCall + 1) : 0;

      if (this.variant === 'AOF') {
        // All-in or Fold bots decide simply
        if (eff > 0.56 || (toCall > 0 && eff > 0.48)) {
          this.applyAction(seatIdx, 'allin');
        } else {
          this.applyAction(seatIdx, 'fold');
        }
        return;
      }

      if (toCall === 0) {
        if (eff > 0.62 || Math.random() < aggression * 0.7) {
          const betSize = Math.max(this.config.bb, Math.round((this.pot * (0.45 + Math.random() * 0.35)) / this.config.bb) * this.config.bb);
          this.applyAction(seatIdx, 'bet', bot.bet + Math.min(bot.chips, betSize));
        } else {
          this.applyAction(seatIdx, 'check');
        }
      } else {
        const callThreshold = Math.max(0.28, potOdds * 1.15);
        if (eff < callThreshold && toCall > this.config.bb) {
          this.applyAction(seatIdx, 'fold');
        } else if (eff < 0.25 && toCall > 0) {
          this.applyAction(seatIdx, 'fold');
        } else if ((eff > 0.76 || Math.random() < aggression * 0.5) && bot.chips > toCall + this.minRaise) {
          const raiseAmt = this.currentBet + Math.max(this.minRaise, Math.round((this.pot * 0.6) / this.config.bb) * this.config.bb);
          this.applyAction(seatIdx, 'raise', raiseAmt);
        } else {
          this.applyAction(seatIdx, 'call');
        }
      }
    }
  }

  global.PokerTableEngine = PokerTableEngine;
})(window);
