/**
 * Club, Union, VIP, Rake, Jackpot & HUD Store persisted in localStorage
 */
(function (global) {
  const STORAGE_KEY = 'xclub_poker_state_v2';

  const AVATARS = ['PO', 'AC', 'KG', 'QN', 'JK', 'SP', 'HD', 'DM', 'CL', 'VR'];
  const AVATAR_COLORS = [
    '#2f5d8a', '#2c7a57', '#8a6232', '#6b4c7a', '#8c3d46', '#3d6e78', '#4f5d75', '#735a43'
  ];

  const VIP_TIERS = [
    { id: 'Standard', label: 'Standard', cost: 0, badge: 'STD', perks: 'Fair Play · Standard Table Access' },
    { id: 'Silver', label: 'Silver VIP', cost: 300, badge: 'SLV', perks: 'Custom Profile Frame & Badge' },
    { id: 'Gold', label: 'Gold VIP', cost: 800, badge: 'GLD', perks: 'Rabbit Hunt (Peek Unopened Cards) + Profile FX' },
    { id: 'Black', label: 'Black VIP', cost: 1500, badge: 'BLK', perks: 'All Profile Auras + Rabbit Hunt + RIT Badge' }
  ];

  function defaultState() {
    return {
      user: {
        id: 'U' + Math.floor(100000 + Math.random() * 900000),
        name: 'Player One',
        avatar: 'PO',
        avatarColor: '#2f5d8a',
        diamonds: 1200,
        vipTier: 'Gold' // Start with Gold VIP so user can test HUD & Rabbit Hunt right away!
      },
      activeClubId: '888888',
      hudStats: {}, // { playerName: { hands, vpip, pfr, won } }
      clubs: [
        {
          id: '888888',
          name: 'Bangkok Elite Club',
          badge: 'BK',
          unionId: 'UN-TH01',
          unionName: 'ASEAN Mega Union',
          referralId: 'AG-8801',
          owner: 'You (Owner)',
          isOwner: true,
          userChips: 50000,
          clubBank: 1000000,
          jackpotPool: 18450,
          totalRake: 4200,
          userPnl: 0,
          userRake: 0,
          members: [
            { id: 'M101', name: 'Somchai_Pro', avatar: 'SP', color: '#2c7a57', chips: 24500, role: 'Member', pnl: +3400, rake: 820 },
            { id: 'M102', name: 'NongPloy99', avatar: 'NP', color: '#6b4c7a', chips: 18200, role: 'Agent', pnl: +1200, rake: 1450 },
            { id: 'M103', name: 'Shark_BKK', avatar: 'SB', color: '#3d6e78', chips: 62000, role: 'Member', pnl: +9800, rake: 1230 },
            { id: 'M104', name: 'KengAllIn', avatar: 'KA', color: '#8c3d46', chips: 9800, role: 'Member', pnl: -4100, rake: 700 }
          ],
          transactions: [
            { time: 'Today', type: 'Welcome Bonus', target: 'You', amount: +50000 }
          ],
          tables: [
            { id: 'T1', name: 'Micro Chill #1', variant: 'NLH', sb: 5, bb: 10, minBuyIn: 200, maxBuyIn: 2000, maxSeats: 6, botCount: 5, rakePct: 5, rakeCapBB: 3, bombPot: false, gpsRestrict: true, ipRestrict: true },
            { id: 'T2', name: 'PLO4 Action #2', variant: 'PLO4', sb: 10, bb: 20, minBuyIn: 400, maxBuyIn: 4000, maxSeats: 6, botCount: 5, rakePct: 5, rakeCapBB: 3, bombPot: false, gpsRestrict: true, ipRestrict: true },
            { id: 'T3', name: '6+ Short Deck Turbo', variant: 'SHORT', sb: 25, bb: 50, minBuyIn: 1000, maxBuyIn: 10000, maxSeats: 6, botCount: 5, rakePct: 4, rakeCapBB: 3, bombPot: false, gpsRestrict: true, ipRestrict: false },
            { id: 'T4', name: 'AoF Turbo 8BB', variant: 'AOF', sb: 25, bb: 50, minBuyIn: 400, maxBuyIn: 400, maxSeats: 6, botCount: 5, rakePct: 3, rakeCapBB: 2, bombPot: false, gpsRestrict: true, ipRestrict: true },
            { id: 'T5', name: 'Daily MTT 5,000 GTD', variant: 'MTT', sb: 15, bb: 30, minBuyIn: 500, maxBuyIn: 500, maxSeats: 6, botCount: 5, rakePct: 0, rakeCapBB: 0, bombPot: false, gpsRestrict: true, ipRestrict: true },
            { id: 'T6', name: 'Bomb Pot Crazy 6-Max', variant: 'NLH', sb: 25, bb: 50, minBuyIn: 1000, maxBuyIn: 10000, maxSeats: 6, botCount: 5, rakePct: 5, rakeCapBB: 4, bombPot: true, gpsRestrict: true, ipRestrict: true },
            { id: 'T7', name: 'สามกอง 13 ใบ Club', variant: 'SAMGONG', sb: 25, bb: 50, minBuyIn: 500, maxBuyIn: 10000, maxSeats: 4, botCount: 3, rakePct: 3, rakeCapBB: 3, rakeMode: 'per_hand', sessionHands: 20, bombPot: false, gpsRestrict: true, ipRestrict: true },
            { id: 'T8', name: 'สามกองป๊อกเด้ง Thai', variant: 'POK_SAMGONG', sb: 25, bb: 50, minBuyIn: 500, maxBuyIn: 10000, maxSeats: 4, botCount: 3, rakePct: 3, rakeCapBB: 3, rakeMode: 'per_hand', sessionHands: 20, bombPot: false, gpsRestrict: true, ipRestrict: true },
            { id: 'T9', name: 'OFC Pineapple Pro', variant: 'OFC', sb: 25, bb: 50, minBuyIn: 500, maxBuyIn: 10000, maxSeats: 3, botCount: 2, rakePct: 3, rakeCapBB: 3, rakeMode: 'per_session', sessionHands: 20, bombPot: false, gpsRestrict: true, ipRestrict: true },
            { id: 'T10', name: 'Badugi Lowball Draw', variant: 'BADUGI', sb: 10, bb: 20, minBuyIn: 400, maxBuyIn: 4000, maxSeats: 4, botCount: 3, rakePct: 4, rakeCapBB: 3, rakeMode: 'per_hand', sessionHands: 20, bombPot: false, gpsRestrict: true, ipRestrict: true },
            { id: 'T11', name: 'Big 2 (ไพ่ใหญ่สอง)', variant: 'BIG2', sb: 10, bb: 20, minBuyIn: 400, maxBuyIn: 4000, maxSeats: 4, botCount: 3, rakePct: 4, rakeCapBB: 3, rakeMode: 'per_session', sessionHands: 20, bombPot: false, gpsRestrict: true, ipRestrict: true },
            { id: 'T12', name: 'Full Ring 9-Max', variant: 'NLH', sb: 50, bb: 100, minBuyIn: 2000, maxBuyIn: 20000, maxSeats: 9, botCount: 7, rakePct: 5, rakeCapBB: 3, bombPot: false, gpsRestrict: true, ipRestrict: true }
          ]
        },
        {
          id: '999999',
          name: 'Siam Turbo Union',
          badge: 'ST',
          unionId: 'UN-SEA9',
          unionName: 'Siam Fast Union',
          referralId: 'AG-9910',
          owner: 'Union Master',
          isOwner: false,
          userChips: 25000,
          clubBank: 500000,
          jackpotPool: 9200,
          totalRake: 1850,
          userPnl: 0,
          userRake: 0,
          members: [
            { id: 'M201', name: 'TurboKing', avatar: 'TK', color: '#8a6232', chips: 40000, role: 'Owner', pnl: +5600, rake: 1100 },
            { id: 'M202', name: 'LuckyCat', avatar: 'LC', color: '#4f5d75', chips: 15000, role: 'Member', pnl: -1200, rake: 750 }
          ],
          transactions: [
            { time: 'Today', type: 'Join Bonus', target: 'You', amount: +25000 }
          ],
          tables: [
            { id: 'T10', name: 'Fast NLH 6-Max', variant: 'NLH', sb: 10, bb: 20, minBuyIn: 400, maxBuyIn: 4000, maxSeats: 6, botCount: 5, rakePct: 5, rakeCapBB: 3, bombPot: false, gpsRestrict: true, ipRestrict: true },
            { id: 'T11', name: 'PLO4 Deep Stack', variant: 'PLO4', sb: 50, bb: 100, minBuyIn: 2000, maxBuyIn: 20000, maxSeats: 6, botCount: 5, rakePct: 5, rakeCapBB: 3, bombPot: true, gpsRestrict: true, ipRestrict: true }
          ]
        }
      ]
    };
  }

  let state = load();

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.clubs && parsed.clubs.length > 0) {
          if (!parsed.hudStats) parsed.hudStats = {};
          if (parsed.user && (!parsed.user.avatar || !/^[A-Za-z0-9]{1,2}$/.test(parsed.user.avatar))) {
            parsed.user.avatar = 'PO';
          }
          if (parsed.user && !parsed.user.avatarColor) {
            parsed.user.avatarColor = '#2f5d8a';
          }
          parsed.clubs.forEach(c => {
            if (!c.badge || !/^[A-Za-z0-9]{1,2}$/.test(c.badge)) {
              c.badge = (c.name || 'CL').slice(0, 2).toUpperCase();
            }
            (c.members || []).forEach(m => {
              if (!m.avatar || !/^[A-Za-z0-9]{1,2}$/.test(m.avatar)) {
                m.avatar = (m.name || 'PL').slice(0, 2).toUpperCase();
              }
            });
          });
          // Ensure default club has all 10 game tables & updated rakeMode metadata
          const defClub = parsed.clubs.find(c => c.id === '888888');
          if (defClub && defClub.tables) {
            const defaults = defaultState().clubs[0].tables;
            const existingVars = new Set(defClub.tables.map(t => t.variant));
            const extras = defaults.filter(t => !existingVars.has(t.variant));
            if (extras.length > 0) defClub.tables.push(...extras);
            defClub.tables.forEach(t => {
              const def = defaults.find(d => d.variant === t.variant);
              if (def && !t.rakeMode) {
                t.rakeMode = def.rakeMode || 'per_hand';
                t.sessionHands = def.sessionHands || 20;
                t.rakePct = def.rakePct;
              }
            });
          }
          return parsed;
        }
      }
    } catch (e) {}
    return defaultState();
  }

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {}
  }

  function getState() { return state; }
  function getActiveClub() {
    return state.clubs.find(c => c.id === state.activeClubId) || state.clubs[0];
  }
  function setActiveClub(clubId) {
    state.activeClubId = clubId;
    save();
  }

  function updateUser(name, avatar, avatarColor) {
    if (name && name.trim()) state.user.name = name.trim().slice(0, 18);
    if (avatar) state.user.avatar = avatar;
    if (avatarColor) state.user.avatarColor = avatarColor;
    save();
  }

  function buyVipTier(tierId) {
    const tier = VIP_TIERS.find(t => t.id === tierId);
    if (!tier) return { ok: false, error: 'Tier not found' };
    if (state.user.vipTier === tierId) return { ok: true };
    if (state.user.diamonds < tier.cost) return { ok: false, error: `Need ${tier.cost} Diamonds` };
    state.user.diamonds -= tier.cost;
    state.user.vipTier = tierId;
    save();
    return { ok: true, tier };
  }

  function addDiamonds(amount) {
    state.user.diamonds += amount;
    save();
  }

  function createClub(name, badge) {
    const id = String(Math.floor(100000 + Math.random() * 900000));
    const cleanName = name.trim().slice(0, 28) || `Club #${id}`;
    const club = {
      id,
      name: cleanName,
      badge: badge || cleanName.slice(0, 2).toUpperCase(),
      unionId: 'UN-IND',
      unionName: 'Private Club',
      referralId: 'AG-' + id.slice(0, 4),
      owner: `${state.user.name} (Owner)`,
      isOwner: true,
      userChips: 50000,
      clubBank: 1000000,
      jackpotPool: 5000,
      totalRake: 0,
      userPnl: 0,
      userRake: 0,
      members: [
        { id: 'M' + id.slice(0, 3), name: 'Bot_Dealer', avatar: 'BD', color: '#4f5d75', chips: 20000, role: 'Member', pnl: 0, rake: 0 }
      ],
      transactions: [
        { time: nowTime(), type: 'Club Created', target: 'You', amount: +50000 }
      ],
      tables: [
        { id: 'T' + Date.now(), name: 'Main NLH #1', variant: 'NLH', sb: 10, bb: 20, minBuyIn: 400, maxBuyIn: 4000, maxSeats: 6, botCount: 5, rakePct: 5, rakeCapBB: 3, bombPot: false, gpsRestrict: true, ipRestrict: true },
        { id: 'TP' + Date.now(), name: 'Main PLO4 #2', variant: 'PLO4', sb: 10, bb: 20, minBuyIn: 400, maxBuyIn: 4000, maxSeats: 6, botCount: 5, rakePct: 5, rakeCapBB: 3, bombPot: false, gpsRestrict: true, ipRestrict: true }
      ]
    };
    state.clubs.unshift(club);
    state.activeClubId = id;
    save();
    return club;
  }

  function joinClubById(clubId, referralId = '') {
    const cleanId = String(clubId).trim();
    const existing = state.clubs.find(c => c.id === cleanId);
    if (existing) {
      state.activeClubId = existing.id;
      save();
      return { club: existing, created: false };
    }
    const club = {
      id: cleanId,
      name: `Club #${cleanId}`,
      badge: 'CL',
      unionId: 'UN-JOIN',
      unionName: 'Partner Union',
      referralId: referralId || 'AG-0001',
      owner: 'Club Admin',
      isOwner: false,
      userChips: 20000,
      clubBank: 500000,
      jackpotPool: 8000,
      totalRake: 0,
      userPnl: 0,
      userRake: 0,
      members: [
        { id: 'M901', name: 'AceHunter', avatar: 'AH', color: '#8a6232', chips: 32000, role: 'Owner', pnl: 2100, rake: 540 },
        { id: 'M902', name: 'RiverRat', avatar: 'RR', color: '#735a43', chips: 14000, role: 'Member', pnl: -800, rake: 320 }
      ],
      transactions: [
        { time: nowTime(), type: 'Joined Club', target: 'You', amount: +20000 }
      ],
      tables: [
        { id: 'TJ1', name: 'NLH 10/20', variant: 'NLH', sb: 10, bb: 20, minBuyIn: 400, maxBuyIn: 4000, maxSeats: 6, botCount: 5, rakePct: 5, rakeCapBB: 3, bombPot: false, gpsRestrict: true, ipRestrict: true },
        { id: 'TJ2', name: 'PLO4 25/50', variant: 'PLO4', sb: 25, bb: 50, minBuyIn: 1000, maxBuyIn: 10000, maxSeats: 6, botCount: 5, rakePct: 5, rakeCapBB: 3, bombPot: false, gpsRestrict: true, ipRestrict: true }
      ]
    };
    state.clubs.unshift(club);
    state.activeClubId = club.id;
    save();
    return { club, created: true };
  }

  function createTable(clubId, { name, variant = 'NLH', sb, bb, maxSeats, rakePct = 5, rakeMode = 'per_hand', sessionHands = 20, bombPot = false, gpsRestrict = true, ipRestrict = true }) {
    const club = state.clubs.find(c => c.id === clubId);
    if (!club) return null;
    const table = {
      id: 'T' + Date.now(),
      name: name.trim().slice(0, 26) || `${variant} ${sb}/${bb}`,
      variant,
      sb: Number(sb),
      bb: Number(bb),
      minBuyIn: Number(bb) * 20,
      maxBuyIn: Number(bb) * 200,
      maxSeats: Number(maxSeats) === 9 ? 9 : 6,
      botCount: Number(maxSeats) === 9 ? 7 : 5,
      rakePct: Number(rakePct),
      rakeCapBB: 3,
      rakeMode: rakeMode === 'per_session' ? 'per_session' : 'per_hand',
      sessionHands: Number(sessionHands) || 20,
      bombPot: !!bombPot,
      gpsRestrict: !!gpsRestrict,
      ipRestrict: !!ipRestrict
    };
    club.tables.unshift(table);
    save();
    return table;
  }

  function adjustUserChips(clubId, delta, reason = 'Table Buy-in / Cashout') {
    const club = state.clubs.find(c => c.id === clubId);
    if (!club) return 0;
    club.userChips = Math.max(0, Math.round(club.userChips + delta));
    if (delta !== 0) {
      club.transactions.unshift({
        time: nowTime(),
        type: reason,
        target: 'You',
        amount: Math.round(delta)
      });
      if (club.transactions.length > 40) club.transactions.pop();
    }
    save();
    return club.userChips;
  }

  function recordHandEconomics(clubId, { rakeAmount = 0, jackpotContribution = 0, jackpotWon = 0, heroNet = 0 }) {
    const club = state.clubs.find(c => c.id === clubId);
    if (!club) return;
    club.totalRake = (club.totalRake || 0) + Math.round(rakeAmount);
    club.jackpotPool = Math.max(0, (club.jackpotPool || 0) + Math.round(jackpotContribution) - Math.round(jackpotWon));
    club.userPnl = (club.userPnl || 0) + Math.round(heroNet);
    if (rakeAmount > 0) {
      club.userRake = (club.userRake || 0) + Math.round(rakeAmount * 0.2);
    }
    save();
  }

  function recordHudEvent(playerName, { handDealt = false, vpip = false, pfr = false, won = false }) {
    if (!state.hudStats[playerName]) {
      state.hudStats[playerName] = { hands: 0, vpip: 0, pfr: 0, won: 0 };
    }
    const s = state.hudStats[playerName];
    if (handDealt) s.hands++;
    if (vpip) s.vpip++;
    if (pfr) s.pfr++;
    if (won) s.won++;
    save();
  }

  function getHudStats(playerName) {
    const s = state.hudStats[playerName] || { hands: 0, vpip: 0, pfr: 0, won: 0 };
    if (s.hands === 0) return { hands: 0, vpipPct: 0, pfrPct: 0, winPct: 0 };
    return {
      hands: s.hands,
      vpipPct: Math.round((s.vpip / s.hands) * 100),
      pfrPct: Math.round((s.pfr / s.hands) * 100),
      winPct: Math.round((s.won / s.hands) * 100)
    };
  }

  function cashierAction(clubId, targetId, amount, mode) {
    const club = state.clubs.find(c => c.id === clubId);
    if (!club || amount <= 0) return { ok: false, error: 'Invalid amount' };

    if (targetId === 'SELF') {
      if (mode === 'send') {
        club.userChips += amount;
        club.clubBank = Math.max(0, club.clubBank - amount);
        club.transactions.unshift({ time: nowTime(), type: 'Admin Top-up', target: 'You', amount: +amount });
      } else {
        const take = Math.min(club.userChips, amount);
        club.userChips -= take;
        club.clubBank += take;
        club.transactions.unshift({ time: nowTime(), type: 'Admin Claim', target: 'You', amount: -take });
      }
      save();
      return { ok: true };
    }

    const member = club.members.find(m => m.id === targetId);
    if (!member) return { ok: false, error: 'Member not found' };

    if (mode === 'send') {
      member.chips += amount;
      club.clubBank = Math.max(0, club.clubBank - amount);
      club.transactions.unshift({ time: nowTime(), type: 'Send Chips', target: member.name, amount: +amount });
    } else {
      const take = Math.min(member.chips, amount);
      member.chips -= take;
      club.clubBank += take;
      club.transactions.unshift({ time: nowTime(), type: 'Claim Chips', target: member.name, amount: -take });
    }
    if (club.transactions.length > 40) club.transactions.pop();
    save();
    return { ok: true };
  }

  function exportClubReport(clubId) {
    const club = state.clubs.find(c => c.id === clubId);
    if (!club) return '';
    const lines = [
      `Club Report: ${club.name} (${club.id})`,
      `Union: ${club.unionName} (${club.unionId})`,
      `Total Rake: ${club.totalRake || 0}`,
      `Jackpot Pool: ${club.jackpotPool || 0}`,
      `---`,
      `Member,Role,Chips,P&L,Rake`,
      `You (${state.user.name}),Owner,${club.userChips},${club.userPnl || 0},${club.userRake || 0}`
    ];
    club.members.forEach(m => {
      lines.push(`${m.name},${m.role},${m.chips},${m.pnl || 0},${m.rake || 0}`);
    });
    return lines.join('\n');
  }

  function nowTime() {
    return new Date().toTimeString().slice(0, 5);
  }

  global.ClubStore = {
    AVATARS,
    AVATAR_COLORS,
    VIP_TIERS,
    getState,
    getActiveClub,
    setActiveClub,
    updateUser,
    buyVipTier,
    addDiamonds,
    createClub,
    joinClubById,
    createTable,
    adjustUserChips,
    recordHandEconomics,
    recordHudEvent,
    getHudStats,
    cashierAction,
    exportClubReport
  };
})(window);
