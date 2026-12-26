/**
 * X-Club Poker UI Controller (Full X-Poker Feature Suite)
 */
(function () {
  const SUIT_SYMBOLS = { s: '♠', h: '♥', d: '♦', c: '♣' };
  const RED_SUITS = new Set(['h', 'd']);

  // Portrait-optimized seat coordinates (% of poker-felt-wrapper) for 6-Max and 9-Max
  const SEAT_POS_6 = [
    { x: 50, y: 92 }, // 0: Hero (bottom center)
    { x: 10, y: 66 }, // 1: bottom-left
    { x: 11, y: 26 }, // 2: top-left
    { x: 50, y: 7 },  // 3: top-center
    { x: 89, y: 26 }, // 4: top-right
    { x: 90, y: 66 }  // 5: bottom-right
  ];
  const SEAT_POS_9 = [
    { x: 50, y: 93 },
    { x: 14, y: 78 },
    { x: 7,  y: 54 },
    { x: 11, y: 28 },
    { x: 30, y: 8 },
    { x: 70, y: 8 },
    { x: 89, y: 28 },
    { x: 93, y: 54 },
    { x: 86, y: 78 }
  ];

  let activeEngine = null;
  let activeSpecialGame = null;
  let pendingTableConfig = null;
  let currentSnapshot = null;
  let selectedAvatar = 'PO';
  let selectedAvatarColor = '#2f5d8a';
  let activeTableFilter = 'ALL';
  let timerRafId = null;
  let prevBoardCount = 0;
  let prevHandNumber = 0;

  let replayFrames = [];
  let replayIdx = 0;
  let replayTimerId = null;

  const $ = id => document.getElementById(id);

  function init() {
    bindLobbyEvents();
    bindTableEvents();
    bindModalEvents();
    renderLobby();
  }

  // ==================== LOBBY ====================
  function renderLobby() {
    const st = ClubStore.getState();
    const club = ClubStore.getActiveClub();

    const avEl = $('lobby-avatar');
    avEl.textContent = st.user.avatar;
    avEl.className = 'monogram-sm';
    avEl.style.background = st.user.avatarColor || '#2f5d8a';
    $('lobby-username').textContent = st.user.name;
    $('lobby-vip-badge').textContent = st.user.vipTier;
    $('lobby-diamonds').textContent = `${st.user.diamonds.toLocaleString()} pts`;

    const clubList = $('club-list');
    clubList.innerHTML = '';
    st.clubs.forEach(c => {
      const el = document.createElement('div');
      el.className = `club-chip-card ${c.id === club.id ? 'active' : ''}`;
      el.innerHTML = `
        <div class="badge" style="font-size:13px;font-weight:700;color:var(--accent);">${escapeHtml(c.badge)}</div>
        <div>
          <div class="name">${escapeHtml(c.name)}</div>
          <div class="id">ID: ${c.id} · ${c.userChips.toLocaleString()} chips</div>
        </div>
      `;
      el.onclick = () => { ClubStore.setActiveClub(c.id); renderLobby(); };
      clubList.appendChild(el);
    });

    $('club-badge').textContent = club.badge;
    $('club-name').textContent = club.name;
    $('club-id-tag').textContent = `ID: ${club.id}`;
    $('club-union-tag').textContent = club.unionName;
    $('club-owner').textContent = `Owner: ${club.owner} · ${club.members.length + 1} Members · Ref: ${club.referralId}`;
    $('club-user-chips').textContent = club.userChips.toLocaleString();
    $('club-jackpot').textContent = (club.jackpotPool || 0).toLocaleString();
    $('club-rake').textContent = (club.totalRake || 0).toLocaleString();

    const grid = $('table-grid');
    grid.innerHTML = '';
    const tables = club.tables.filter(t => {
      if (activeTableFilter === 'ALL') return true;
      if (activeTableFilter === 'BOMB') return !!t.bombPot;
      return (t.variant || 'NLH') === activeTableFilter;
    });

    tables.forEach(t => {
      const v = t.variant || 'NLH';
      const card = document.createElement('div');
      card.className = 'table-card';
      card.innerHTML = `
        <div class="table-card-top">
          <div class="table-card-name"><span class="variant-badge ${v}">${v}</span> ${escapeHtml(t.name)}</div>
          <span class="blinds-badge">${t.sb}/${t.bb}</span>
        </div>
        <div class="table-tags-row">
          <span class="mini-tag">${t.maxSeats}-Max</span>
          <span class="mini-tag">Rake ${t.rakePct || 5}%${t.rakeMode === 'per_session' ? ` (${t.sessionHands || 20}H)` : ''}</span>
          ${t.bombPot ? '<span class="mini-tag bomb">Bomb Pot</span>' : ''}
          ${t.gpsRestrict ? '<span class="mini-tag">GPS</span>' : ''}
          ${t.ipRestrict ? '<span class="mini-tag">IP</span>' : ''}
        </div>
        <div class="table-card-meta">
          <span>Buy-in ${t.minBuyIn.toLocaleString()} – ${t.maxBuyIn.toLocaleString()}</span>
          <span style="color:#6bc49c;">${t.botCount || 5}/${t.maxSeats} seated</span>
        </div>
        <button class="btn btn-emerald btn-block">Join Table</button>
      `;
      card.querySelector('button').onclick = () => openBuyInModal(t);
      grid.appendChild(card);
    });
  }

  function bindLobbyEvents() {
    $('btn-sound-lobby').onclick = toggleSound;
    $('btn-sound-table').onclick = toggleSound;

    $('btn-profile').onclick = () => {
      const st = ClubStore.getState();
      $('input-username').value = st.user.name;
      selectedAvatar = st.user.avatar;
      selectedAvatarColor = st.user.avatarColor || '#2f5d8a';
      renderAvatarPicker();
      openModal('modal-profile');
    };
    $('btn-vip-shortcut').onclick = () => {
      renderConsoleModal('tab-vip');
      openModal('modal-cashier');
    };
    $('btn-create-club').onclick = () => { $('input-club-name').value = ''; openModal('modal-create-club'); };
    $('btn-join-club').onclick = () => { $('input-join-club-id').value = ''; $('input-join-ref-id').value = ''; openModal('modal-join-club'); };
    $('btn-create-table').onclick = () => { $('input-table-name').value = ''; openModal('modal-create-table'); };
    $('btn-cashier').onclick = () => { renderConsoleModal('tab-cashier'); openModal('modal-cashier'); };

    document.querySelectorAll('.filter-tab').forEach(btn => {
      btn.onclick = () => {
        document.querySelectorAll('.filter-tab').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        activeTableFilter = btn.dataset.filter;
        renderLobby();
      };
    });
  }

  function toggleSound() {
    const next = !PokerAudio.isMuted();
    PokerAudio.setMuted(next);
    const icon = next ? '🔇' : '🔊';
    $('btn-sound-lobby').textContent = icon;
    $('btn-sound-table').textContent = icon;
  }

  function renderAvatarPicker() {
    const container = $('avatar-picker');
    container.innerHTML = '';
    ClubStore.AVATARS.forEach(av => {
      const btn = document.createElement('button');
      btn.className = `avatar-opt ${av === selectedAvatar ? 'selected' : ''}`;
      btn.style.fontSize = '12px';
      btn.style.fontWeight = '700';
      btn.textContent = av;
      btn.onclick = () => { selectedAvatar = av; renderAvatarPicker(); };
      container.appendChild(btn);
    });
    const colors = $('avatar-color-picker');
    if (colors) {
      colors.innerHTML = '';
      ClubStore.AVATAR_COLORS.forEach(col => {
        const dot = document.createElement('button');
        dot.className = `avatar-color-dot ${col === selectedAvatarColor ? 'selected' : ''}`;
        dot.style.background = col;
        dot.onclick = () => { selectedAvatarColor = col; renderAvatarPicker(); };
        colors.appendChild(dot);
      });
    }
  }

  // ==================== MODALS ====================
  function openModal(modalId) {
    $('modal-backdrop').classList.remove('hidden');
    document.querySelectorAll('.modal').forEach(m => m.classList.add('hidden'));
    $(modalId).classList.remove('hidden');
  }
  function closeModals() {
    $('modal-backdrop').classList.add('hidden');
    document.querySelectorAll('.modal').forEach(m => m.classList.add('hidden'));
  }

  function openBuyInModal(tableConfig) {
    const club = ClubStore.getActiveClub();
    if (club.userChips < tableConfig.minBuyIn) {
      alert(`Not enough Club Chips (need ${tableConfig.minBuyIn.toLocaleString()}). Open Cashier to top up!`);
      return;
    }
    pendingTableConfig = tableConfig;
    const maxAllowed = Math.min(tableConfig.maxBuyIn, club.userChips);
    const minAllowed = tableConfig.minBuyIn;
    const defaultBuyIn = Math.min(maxAllowed, Math.max(minAllowed, tableConfig.bb * 50));

    $('buyin-table-name').textContent = `${tableConfig.name} • ${tableConfig.variant || 'NLH'} (${tableConfig.sb}/${tableConfig.bb})`;
    $('buyin-table-rules').textContent =
      `Rake: ${tableConfig.rakePct || 5}% (${tableConfig.rakeMode === 'per_session' ? `Per-Session ${tableConfig.sessionHands || 20} hands` : 'Per-Hand'})` +
      (tableConfig.bombPot ? ' · Bomb Pot' : '') +
      (tableConfig.gpsRestrict ? ' · GPS' : '') +
      (tableConfig.ipRestrict ? ' · IP' : '');
    $('buyin-available').textContent = `${club.userChips.toLocaleString()} chips`;

    const slider = $('buyin-slider');
    slider.min = minAllowed;
    slider.max = maxAllowed;
    slider.step = tableConfig.bb;
    slider.value = defaultBuyIn;
    $('buyin-val').textContent = Number(defaultBuyIn).toLocaleString();
    slider.oninput = () => { $('buyin-val').textContent = Number(slider.value).toLocaleString(); };

    openModal('modal-buyin');
  }

  function renderConsoleModal(defaultTab) {
    const club = ClubStore.getActiveClub();
    const st = ClubStore.getState();

    // Switch tab
    document.querySelectorAll('.modal-tab').forEach(t => t.classList.toggle('active', t.dataset.tab === defaultTab));
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.toggle('hidden', p.id !== defaultTab));

    // Cashier
    $('cashier-your-chips').textContent = `${club.userChips.toLocaleString()} chips`;
    $('cashier-bank').textContent = `${club.clubBank.toLocaleString()} chips`;
    const sel = $('cashier-target');
    sel.innerHTML = `<option value="SELF">You (${st.user.name})</option>`;
    club.members.forEach(m => {
      const opt = document.createElement('option');
      opt.value = m.id;
      opt.textContent = `[${m.avatar}] ${m.name} · ${m.role} (${m.chips.toLocaleString()})`;
      sel.appendChild(opt);
    });
    const txList = $('cashier-tx-list');
    txList.innerHTML = '';
    club.transactions.forEach(tx => {
      const div = document.createElement('div');
      div.className = 'tx-item';
      const pos = tx.amount >= 0;
      div.innerHTML = `
        <span>[${tx.time}] ${escapeHtml(tx.type)} → ${escapeHtml(tx.target)}</span>
        <span class="${pos ? 'tx-pos' : 'tx-neg'}">${pos ? '+' : ''}${tx.amount.toLocaleString()}</span>
      `;
      txList.appendChild(div);
    });

    // Members & Report
    $('rep-ref-id').textContent = club.referralId;
    const mList = $('members-list');
    mList.innerHTML = '';
    const youRow = document.createElement('div');
    youRow.className = 'tx-item';
    youRow.innerHTML = `<span>${st.user.avatar} <strong>${escapeHtml(st.user.name)}</strong> (Owner)</span><span class="${(club.userPnl || 0) >= 0 ? 'tx-pos' : 'tx-neg'}">P&L ${(club.userPnl || 0) >= 0 ? '+' : ''}${(club.userPnl || 0).toLocaleString()}</span>`;
    mList.appendChild(youRow);
    club.members.forEach(m => {
      const row = document.createElement('div');
      row.className = 'tx-item';
      const pnl = m.pnl || 0;
      row.innerHTML = `<span>${m.avatar} ${escapeHtml(m.name)} (${m.role}) • Rake ${m.rake || 0}</span><span class="${pnl >= 0 ? 'tx-pos' : 'tx-neg'}">P&L ${pnl >= 0 ? '+' : ''}${pnl.toLocaleString()}</span>`;
      mList.appendChild(row);
    });

    // VIP Store
    $('vip-current-tier').textContent = st.user.vipTier;
    $('vip-diamond-bal').textContent = `${st.user.diamonds.toLocaleString()} pts`;
    const vipGrid = $('vip-grid');
    vipGrid.innerHTML = '';
    ClubStore.VIP_TIERS.forEach(t => {
      const owned = st.user.vipTier === t.id;
      const card = document.createElement('div');
      card.className = `vip-card ${owned ? 'owned' : ''}`;
      card.innerHTML = `
        <strong>[${t.badge}] ${t.label}</strong>
        <span class="muted">${t.perks}</span>
        <button class="btn ${owned ? 'btn-secondary' : 'btn-gold'} btn-sm">${owned ? 'Active' : `Unlock (${t.cost} pts)`}</button>
      `;
      if (!owned) {
        card.querySelector('button').onclick = () => {
          const res = ClubStore.buyVipTier(t.id);
          if (!res.ok) alert(res.error);
          renderConsoleModal('tab-vip');
          renderLobby();
        };
      }
      vipGrid.appendChild(card);
    });
  }

  function bindModalEvents() {
    document.querySelectorAll('[data-close="true"]').forEach(btn => { btn.onclick = closeModals; });
    document.querySelectorAll('.modal-tab').forEach(tab => {
      tab.onclick = () => renderConsoleModal(tab.dataset.tab);
    });

    $('btn-save-profile').onclick = () => {
      ClubStore.updateUser($('input-username').value, selectedAvatar, selectedAvatarColor);
      closeModals();
      renderLobby();
    };
    $('btn-confirm-create-club').onclick = () => {
      const name = $('input-club-name').value;
      if (!name.trim()) return;
      ClubStore.createClub(name);
      closeModals();
      renderLobby();
    };
    $('btn-confirm-join-club').onclick = () => {
      const id = $('input-join-club-id').value;
      if (!id.trim()) return;
      ClubStore.joinClubById(id, $('input-join-ref-id').value);
      closeModals();
      renderLobby();
    };
    $('btn-confirm-create-table').onclick = () => {
      const club = ClubStore.getActiveClub();
      const [sb, bb] = $('select-blinds').value.split(',').map(Number);
      ClubStore.createTable(club.id, {
        name: $('input-table-name').value,
        variant: $('select-variant').value,
        sb,
        bb,
        maxSeats: Number($('select-seats').value),
        rakePct: Number($('select-rake').value),
        rakeMode: $('select-rake-mode') ? $('select-rake-mode').value : 'per_hand',
        sessionHands: $('select-session-hands') ? Number($('select-session-hands').value) : 20,
        bombPot: $('chk-bombpot').checked,
        gpsRestrict: $('chk-gps').checked,
        ipRestrict: $('chk-ip').checked
      });
      closeModals();
      renderLobby();
    };
    $('btn-cashier-send').onclick = () => doCashier('send');
    $('btn-cashier-claim').onclick = () => doCashier('claim');
    $('btn-export-report').onclick = () => {
      const csv = ClubStore.exportClubReport(ClubStore.getActiveClub().id);
      if (navigator.clipboard) navigator.clipboard.writeText(csv).catch(() => {});
      alert('Club CSV Report copied to clipboard!\n\n' + csv);
    };
    $('btn-free-diamonds').onclick = () => {
      ClubStore.addDiamonds(500);
      renderConsoleModal('tab-vip');
      renderLobby();
    };
    $('btn-confirm-buyin').onclick = () => {
      if (!pendingTableConfig) return;
      const amount = Number($('buyin-slider').value);
      const club = ClubStore.getActiveClub();
      ClubStore.adjustUserChips(club.id, -amount, `Buy-in: ${pendingTableConfig.name}`);
      closeModals();
      enterTable(pendingTableConfig, amount);
    };
  }

  function doCashier(mode) {
    const club = ClubStore.getActiveClub();
    const res = ClubStore.cashierAction(club.id, $('cashier-target').value, Number($('cashier-amount').value), mode);
    if (!res.ok) alert(res.error);
    renderConsoleModal('tab-cashier');
    renderLobby();
  }

  // ==================== TABLE VIEW ====================
  const SPECIAL_VARIANTS = new Set(['SAMGONG', 'POK_SAMGONG', 'OFC', 'BADUGI', 'BIG2']);

  function enterTable(tableConfig, buyInAmount) {
    $('lobby-view').classList.remove('active');
    prevBoardCount = 0;
    prevHandNumber = 0;

    const v = tableConfig.variant || 'NLH';
    if (SPECIAL_VARIANTS.has(v)) {
      $('table-view').classList.remove('active');
      const spView = $('special-game-view');
      spView.classList.add('active');
      const club = ClubStore.getActiveClub();
      const user = ClubStore.getState().user;
      if (activeSpecialGame) activeSpecialGame.destroy();
      activeSpecialGame = new SpecialtyGameController(spView, club.id, tableConfig, user, buyInAmount, remainingChips => {
        if (remainingChips > 0) ClubStore.adjustUserChips(club.id, remainingChips, `Cashout: ${tableConfig.name}`);
        activeSpecialGame = null;
        spView.classList.remove('active');
        $('lobby-view').classList.add('active');
        renderLobby();
      });
      return;
    }

    $('special-game-view').classList.remove('active');
    $('table-view').classList.add('active');

    $('table-variant-badge').textContent = v;
    $('table-variant-badge').className = `variant-badge ${v}`;
    $('table-title-display').textContent = tableConfig.name;
    $('table-blinds-display').textContent = `${tableConfig.sb}/${tableConfig.bb}`;
    $('table-watermark').textContent =
      v === 'PLO4' ? 'X-CLUB OMAHA PLO4' :
      v === 'SHORT' ? 'X-CLUB 6+ SHORT DECK' :
      v === 'AOF' ? 'X-CLUB ALL-IN OR FOLD' :
      v === 'MTT' ? 'X-CLUB TOURNAMENT' :
      "X-CLUB HOLD'EM";
    $('table-security-badges').textContent = [tableConfig.gpsRestrict ? 'GPS' : '', tableConfig.ipRestrict ? 'IP' : ''].filter(Boolean).join(' · ');

    // Hide Rebuy in MTT & AoF; hide Bomb/Straddle in MTT & AoF
    const disableCashControls = v === 'MTT' || v === 'AOF';
    $('btn-rebuy').classList.toggle('hidden', disableCashControls);
    $('btn-toggle-bomb').classList.toggle('hidden', disableCashControls);
    $('btn-toggle-straddle').classList.toggle('hidden', disableCashControls);

    if (activeEngine) activeEngine.destroy();
    const club = ClubStore.getActiveClub();
    const user = ClubStore.getState().user;
    activeEngine = new PokerTableEngine(club.id, tableConfig, user, buyInAmount, renderTable);
    activeEngine.start();
  }

  function leaveTable() {
    if (timerRafId) { cancelAnimationFrame(timerRafId); timerRafId = null; }
    stopReplayAuto();
    if (activeEngine) {
      const cashout = activeEngine.getCashoutAmount();
      if (cashout > 0) {
        const label = activeEngine.variant === 'MTT' ? `MTT Prize: ${activeEngine.config.name}` : `Cashout: ${activeEngine.config.name}`;
        ClubStore.adjustUserChips(activeEngine.clubId, cashout, label);
      }
      activeEngine.destroy();
      activeEngine = null;
    }
    $('table-view').classList.remove('active');
    $('lobby-view').classList.add('active');
    renderLobby();
  }

  function bindTableEvents() {
    $('btn-leave-table').onclick = leaveTable;
    $('btn-toggle-bomb').onclick = () => activeEngine && activeEngine.toggleBombPotNext();
    $('btn-toggle-rit').onclick = () => activeEngine && activeEngine.toggleRunItTwice();
    $('btn-toggle-straddle').onclick = () => activeEngine && activeEngine.toggleStraddle();
    $('btn-rabbit-hunt').onclick = () => {
      if (!activeEngine) return;
      const tier = ClubStore.getState().user.vipTier;
      if (tier !== 'Gold' && tier !== 'Black') {
        alert('Rabbit Hunt is available for Gold / Black VIP Pass holders. Upgrade in Manage Club → VIP Pass!');
        return;
      }
      activeEngine.rabbitHunt();
    };
    $('btn-time-bank').onclick = () => activeEngine && activeEngine.useTimeBank();

    $('btn-replay-close').onclick = () => {
      stopReplayAuto();
      $('replay-panel').classList.add('hidden');
      $('history-list').classList.remove('hidden');
    };
    $('btn-replay-prev').onclick = () => { stopReplayAuto(); stepReplay(-1); };
    $('btn-replay-next').onclick = () => { stopReplayAuto(); stepReplay(1); };
    $('btn-replay-play').onclick = () => {
      if (replayTimerId) { stopReplayAuto(); return; }
      if (replayIdx >= replayFrames.length - 1) replayIdx = 0;
      renderReplayFrame();
      $('btn-replay-play').textContent = 'Pause';
      replayTimerId = setInterval(() => {
        if (replayIdx < replayFrames.length - 1) {
          replayIdx++;
          renderReplayFrame();
        } else {
          stopReplayAuto();
        }
      }, 950);
    };

    $('btn-rebuy').onclick = () => {
      if (!activeEngine) return;
      const club = ClubStore.getActiveClub();
      const addAmt = Math.min(club.userChips, activeEngine.config.bb * 50);
      if (addAmt <= 0) { alert('No Club Chips left!'); return; }
      ClubStore.adjustUserChips(club.id, -addAmt, `Rebuy: ${activeEngine.config.name}`);
      activeEngine.rebuyHero(addAmt);
    };

    $('btn-history').onclick = () => {
      stopReplayAuto();
      $('replay-panel').classList.add('hidden');
      $('history-list').classList.remove('hidden');
      const list = $('history-list');
      list.innerHTML = '';
      const hist = currentSnapshot ? currentSnapshot.history : [];
      if (hist.length === 0) {
        list.innerHTML = '<div class="muted">No completed hands yet.</div>';
      } else {
        hist.forEach(h => {
          const item = document.createElement('div');
          item.className = 'history-item';
          const hasFrames = h.frames && h.frames.length > 0;
          item.innerHTML = `
            <div class="history-item-head">
              <strong>Hand #${h.handNumber} [${h.variant}]: ${escapeHtml(h.summary)}</strong>
              ${hasFrames ? '<button class="btn btn-gold btn-sm">Replay</button>' : ''}
            </div>
            <div class="muted" style="margin-top:4px; white-space:pre-line;">${escapeHtml(h.log.join('\n'))}</div>
          `;
          if (hasFrames) {
            item.querySelector('button').onclick = () => openReplay(h);
          }
          list.appendChild(item);
        });
      }
      openModal('modal-history');
    };

    $('btn-fold').onclick = () => activeEngine && activeEngine.applyAction(0, 'fold');
    $('btn-check-call').onclick = () => {
      if (!activeEngine || !currentSnapshot) return;
      const hero = currentSnapshot.seats[0];
      const toCall = Math.max(0, currentSnapshot.currentBet - hero.bet);
      activeEngine.applyAction(0, toCall === 0 ? 'check' : 'call');
    };
    $('btn-raise').onclick = () => {
      if (!activeEngine || !currentSnapshot) return;
      if (currentSnapshot.variant === 'AOF') {
        activeEngine.applyAction(0, 'allin');
      } else {
        activeEngine.applyAction(0, 'raise', Number($('bet-slider').value));
      }
    };

    document.querySelectorAll('.quick-btn').forEach(btn => {
      btn.onclick = () => {
        if (!currentSnapshot) return;
        const slider = $('bet-slider');
        const minTarget = Number(slider.min);
        const maxTarget = Number(slider.max);
        const pot = currentSnapshot.pot;
        let target = minTarget;
        if (btn.dataset.preset === 'min') target = minTarget;
        else if (btn.dataset.preset === 'half') target = currentSnapshot.currentBet + Math.round(pot * 0.5);
        else if (btn.dataset.preset === 'threeQuarter') target = currentSnapshot.currentBet + Math.round(pot * 0.75);
        else if (btn.dataset.preset === 'pot') target = currentSnapshot.currentBet + pot;
        else if (btn.dataset.preset === 'allin') target = maxTarget;

        target = Math.max(minTarget, Math.min(maxTarget, target));
        slider.value = target;
        $('bet-amount-label').textContent = target.toLocaleString();
        updateRaiseButtonText(target, maxTarget, currentSnapshot.currentBet);
      };
    });

    $('bet-slider').oninput = () => {
      if (!currentSnapshot) return;
      const val = Number($('bet-slider').value);
      const maxVal = Number($('bet-slider').max);
      $('bet-amount-label').textContent = val.toLocaleString();
      updateRaiseButtonText(val, maxVal, currentSnapshot.currentBet);
    };
  }

  function updateRaiseButtonText(val, maxVal, currentBet) {
    const isPLO = currentSnapshot && currentSnapshot.variant === 'PLO4';
    if (val >= maxVal && !isPLO) $('btn-raise').textContent = `All-In ${val.toLocaleString()}`;
    else if (currentBet === 0) $('btn-raise').textContent = `Bet ${val.toLocaleString()}`;
    else $('btn-raise').textContent = `Raise to ${val.toLocaleString()}`;
  }

  function stopReplayAuto() {
    if (replayTimerId) { clearInterval(replayTimerId); replayTimerId = null; }
    const playBtn = $('btn-replay-play');
    if (playBtn) playBtn.textContent = 'Play';
  }

  function openReplay(handObj) {
    replayFrames = handObj.frames || [];
    replayIdx = 0;
    $('replay-title').textContent = `Replay — Hand #${handObj.handNumber} [${handObj.variant}]`;
    $('history-list').classList.add('hidden');
    $('replay-panel').classList.remove('hidden');
    renderReplayFrame();
  }

  function stepReplay(delta) {
    replayIdx = Math.max(0, Math.min(replayFrames.length - 1, replayIdx + delta));
    renderReplayFrame();
  }

  function renderReplayFrame() {
    const f = replayFrames[replayIdx];
    if (!f) return;
    $('replay-pot').textContent = `Pot ${f.pot.toLocaleString()}`;
    $('replay-label').textContent = f.label;
    $('replay-step-label').textContent = `${replayIdx + 1} / ${replayFrames.length}`;
    const b = $('replay-board');
    b.innerHTML = '';
    (f.communityCards || []).forEach(c => b.appendChild(createCardEl(c, true, false)));
    const seatsEl = $('replay-seats');
    seatsEl.innerHTML = '';
    (f.seats || []).forEach(s => {
      const div = document.createElement('div');
      div.className = `replay-seat ${s.folded ? 'folded' : ''}`;
      div.innerHTML = `
        <span style="display:flex;align-items:center;gap:5px;">
          <span class="monogram-sm" style="background:${s.avatarColor || '#3d4a5e'}">${escapeHtml(s.avatar)}</span>
          <strong>${escapeHtml(s.name)}</strong>
        </span>
        <span class="muted">${escapeHtml(s.lastAction || '')}</span>
      `;
      seatsEl.appendChild(div);
    });
  }

  function startTimerLoop() {
    if (timerRafId) cancelAnimationFrame(timerRafId);
    function tick() {
      const bar = document.getElementById('active-turn-timer-bar');
      if (bar && currentSnapshot && currentSnapshot.turnDeadline > 0 && currentSnapshot.turnSeat === 0) {
        const rem = Math.max(0, currentSnapshot.turnDeadline - Date.now());
        const pct = Math.min(100, (rem / (currentSnapshot.turnDuration * 1000)) * 100);
        bar.style.width = `${pct}%`;
        bar.classList.toggle('urgent', rem < 5000);
      }
      timerRafId = requestAnimationFrame(tick);
    }
    timerRafId = requestAnimationFrame(tick);
  }

  function renderTable(snap) {
    currentSnapshot = snap;
    $('hand-num-display').textContent = snap.mttLevel
      ? `Lv.${snap.mttLevel.level} (${snap.mttLevel.sb}/${snap.mttLevel.bb}) · ${snap.mttRemaining} left`
      : `#${snap.handNumber}`;
    $('table-jackpot-pill').textContent = snap.mttLevel
      ? `Prize ${(snap.mttPrizePool || 0).toLocaleString()}`
      : `JP ${(snap.jackpotPool || 0).toLocaleString()}`;
    $('pot-display').textContent = `Pot ${snap.pot.toLocaleString()}${snap.isBombPotHand ? ' · Bomb' : ''}`;
    $('hero-hand-badge').textContent = snap.heroHandName ? `Your Hand: ${snap.heroHandName}` : '';

    const tbBtn = $('btn-time-bank');
    const isHeroTurnNow = snap.turnSeat === 0 && snap.stage !== 'SHOWDOWN';
    tbBtn.classList.toggle('hidden', !isHeroTurnNow);
    tbBtn.textContent = `+15s Bank (${snap.timeBankCount || 0})`;
    tbBtn.disabled = (snap.timeBankCount || 0) <= 0;

    $('btn-toggle-bomb').classList.toggle('active', snap.forceBombPotNext);
    $('btn-toggle-rit').classList.toggle('active', snap.runItTwiceEnabled);
    $('btn-toggle-straddle').classList.toggle('active', snap.straddleNext);
    $('btn-rabbit-hunt').classList.toggle('hidden', !snap.canRabbitHunt);

    const banner = $('table-banner');
    if (snap.bannerText) { banner.textContent = snap.bannerText; banner.classList.remove('hidden'); }
    else banner.classList.add('hidden');

    const winKeys = new Set(snap.winningCardKeys || []);
    const highlightShowdown = snap.stage === 'SHOWDOWN' && winKeys.size > 0;
    const isNewHand = snap.handNumber !== prevHandNumber;
    const newBoardStart = isNewHand ? 0 : prevBoardCount;

    // Primary board (+ Rabbit Hunt cards) — only animate newly dealt cards (no blinking!)
    const comm = $('community-cards');
    comm.innerHTML = '';
    snap.communityCards.forEach((c, idx) => {
      const el = createCardEl(c, false, false, highlightShowdown ? winKeys.has(`${c.rank}${c.suit}`) : null);
      if (idx >= newBoardStart) el.classList.add('card-new');
      comm.appendChild(el);
    });
    snap.rabbitCards.forEach(c => {
      const el = createCardEl(c, false, true, null);
      el.classList.add('card-new');
      comm.appendChild(el);
    });
    prevBoardCount = snap.communityCards.length;
    prevHandNumber = snap.handNumber;

    // Second board (Run It Twice)
    const sb = $('second-board');
    if (snap.secondBoard && snap.secondBoard.length > 0) {
      sb.innerHTML = '';
      sb.classList.remove('hidden');
      snap.secondBoard.forEach(c => sb.appendChild(createCardEl(c, true, false, null)));
    } else {
      sb.classList.add('hidden');
    }

    // Seats
    const layer = $('seats-layer');
    layer.innerHTML = '';
    const coords = snap.maxSeats === 9 ? SEAT_POS_9 : SEAT_POS_6;
    const winnerIds = new Set(snap.winners.map(w => w.id));
    const isPLO = snap.variant === 'PLO4';

    snap.seats.forEach((seat, idx) => {
      if (!seat) return;
      const pos = coords[idx] || { x: 50, y: 50 };
      const el = document.createElement('div');
      const auraClass = seat.aura && seat.aura !== 'none' ? `aura-${seat.aura}` : '';
      el.className = [
        'seat',
        seat.isHuman ? 'hero' : '',
        seat.folded ? 'folded' : '',
        snap.turnSeat === idx ? 'active-turn' : '',
        winnerIds.has(seat.id) ? 'winner' : '',
        auraClass
      ].filter(Boolean).join(' ');
      el.style.left = pos.x + '%';
      el.style.top = pos.y + '%';
      // Fair play (like Natural8): clicking opponent seat does NOT reveal hidden HUD stats

      if (seat.hasCards && !seat.folded) {
        const cardsWrap = document.createElement('div');
        cardsWrap.className = `seat-cards ${isPLO ? 'plo4' : ''}`;
        if (seat.cards.length >= 2) {
          seat.cards.forEach(c => {
            const hl = highlightShowdown ? winKeys.has(`${c.rank}${c.suit}`) : null;
            cardsWrap.appendChild(createCardEl(c, !seat.isHuman, false, hl));
          });
        } else {
          const cnt = isPLO ? 4 : 2;
          for (let i = 0; i < cnt; i++) cardsWrap.appendChild(createCardBackEl(true));
        }
        el.appendChild(cardsWrap);
      }

      const box = document.createElement('div');
      box.className = 'seat-box';
      box.innerHTML = `
        <div class="seat-avatar" style="background:${seat.avatarColor || '#3d4a5e'}">${escapeHtml(seat.avatar)}</div>
        <div class="seat-info">
          <div class="seat-name">${escapeHtml(seat.name)}</div>
          <div class="seat-chips">${seat.chips.toLocaleString()}</div>
        </div>
      `;
      if (snap.dealerSeat === idx) {
        const d = document.createElement('div');
        d.className = 'dealer-btn';
        d.textContent = 'D';
        box.appendChild(d);
      }
      if (snap.sbSeat === idx && snap.stage !== 'WAITING') {
        const sbTag = document.createElement('div');
        sbTag.className = 'blind-tag';
        sbTag.textContent = 'SB';
        box.appendChild(sbTag);
      } else if (snap.bbSeat === idx && snap.stage !== 'WAITING') {
        const bbTag = document.createElement('div');
        bbTag.className = 'blind-tag';
        bbTag.textContent = 'BB';
        box.appendChild(bbTag);
      }
      if (seat.aura && seat.aura !== 'none') {
        const ab = document.createElement('div');
        ab.className = `aura-badge ${seat.aura}`;
        ab.textContent = seat.aura === 'ice' ? 'COLD' : seat.aura === 'fire' ? 'HOT' : 'ON FIRE';
        box.appendChild(ab);
      }
      el.appendChild(box);

      if (snap.turnSeat === idx && seat.isHuman && snap.turnDeadline > 0) {
        const tw = document.createElement('div');
        tw.className = 'turn-timer-wrap';
        tw.style.width = '112px';
        tw.innerHTML = '<div id="active-turn-timer-bar" class="turn-timer-bar"></div>';
        el.appendChild(tw);
      }

      if (seat.bet > 0) {
        const betEl = document.createElement('div');
        betEl.className = 'seat-bet-chip';
        betEl.textContent = seat.bet.toLocaleString();
        el.appendChild(betEl);
      } else if (seat.lastAction) {
        const actEl = document.createElement('div');
        actEl.className = 'seat-action-badge';
        actEl.textContent = seat.lastAction;
        el.appendChild(actEl);
      }

      layer.appendChild(el);
    });

    startTimerLoop();

    // Hero Action Bar
    const hero = snap.seats[0];
    const isHeroTurn = snap.turnSeat === 0 && hero && !hero.folded && !hero.allIn;
    if (isHeroTurn) {
      $('action-bar').classList.remove('hidden');
      $('waiting-turn-msg').classList.add('hidden');

      const toCall = Math.max(0, snap.currentBet - hero.bet);
      let maxTotal = hero.bet + hero.chips;
      if (isPLO && activeEngine) {
        maxTotal = activeEngine.getPotLimitMax(activeEngine.seats[0]);
      }
      const minRaiseTotal = Math.min(maxTotal, snap.currentBet + snap.minRaise);

      $('btn-check-call').textContent =
        toCall === 0 ? 'Check' : `Call ${Math.min(hero.chips, toCall).toLocaleString()}`;
      $('btn-preset-max').textContent = isPLO ? 'Max Pot' : 'All-In';

      const canRaise = hero.chips > toCall && maxTotal >= minRaiseTotal;
      const isAOF = snap.variant === 'AOF';
      $('btn-check-call').classList.toggle('hidden', isAOF);
      $('raise-controls').classList.toggle('hidden', isAOF || !canRaise);
      $('btn-raise').classList.toggle('hidden', !isAOF && !canRaise);
      if (isAOF) {
        $('btn-raise').textContent = `All-In ${hero.chips.toLocaleString()}`;
        const allInTotal = hero.bet + hero.chips;
        $('bet-slider').min = 0;
        $('bet-slider').max = allInTotal;
        $('bet-slider').value = allInTotal;
      } else if (canRaise) {
        const slider = $('bet-slider');
        slider.min = minRaiseTotal;
        slider.max = maxTotal;
        slider.step = snap.config.bb;
        slider.value = minRaiseTotal;
        $('bet-amount-label').textContent = minRaiseTotal.toLocaleString();
        updateRaiseButtonText(minRaiseTotal, maxTotal, snap.currentBet);
      }
    } else {
      $('action-bar').classList.add('hidden');
      $('waiting-turn-msg').classList.remove('hidden');
      $('waiting-turn-msg').textContent =
        snap.stage === 'SHOWDOWN'
          ? 'Showdown! Dealing next hand...'
          : snap.turnSeat >= 0 && snap.seats[snap.turnSeat]
          ? `${snap.seats[snap.turnSeat].name} is thinking...`
          : 'Dealing...';
    }
  }

  function createCardEl(card, small, isRabbit, isWinnerHighlight = null) {
    const el = document.createElement('div');
    const isRed = RED_SUITS.has(card.suit);
    const hlClass = isWinnerHighlight === true ? 'winning-card' : isWinnerHighlight === false ? 'dimmed-card' : '';
    el.className = `card ${isRed ? 'red' : 'black'} ${small ? 'sm' : ''} ${isRabbit ? 'rabbit' : ''} ${hlClass}`;
    const rankStr = PokerEvaluator.RANK_NAMES[card.rank];
    const suitStr = SUIT_SYMBOLS[card.suit];
    el.innerHTML = `<span class="card-rank">${rankStr}</span><span class="card-suit">${suitStr}</span><span class="card-rank-sm">${rankStr}</span>`;
    return el;
  }

  function createCardBackEl(small) {
    const el = document.createElement('div');
    el.className = `card back ${small ? 'sm' : ''}`;
    return el;
  }

  function escapeHtml(str) {
    return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  document.addEventListener('DOMContentLoaded', init);
})();
