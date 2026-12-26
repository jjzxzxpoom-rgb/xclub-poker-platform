/**
 * Multi-Variant Poker Hand Evaluator
 * Supports:
 * - NLH (Texas Hold'em: best 5 of up to 7 cards)
 * - PLO4 (Pot-Limit Omaha: EXACTLY 2 of 4 hole cards + EXACTLY 3 of 5 board cards)
 * - SHORT (6+ Short Deck: 36-card deck 6..A, Flush beats Full House, A-6-7-8-9 wheel straight)
 * Cards are objects: { rank: 2..14 (14=Ace), suit: 's'|'h'|'d'|'c' }
 */
(function (global) {
  const RANK_NAMES = {
    2: '2', 3: '3', 4: '4', 5: '5', 6: '6', 7: '7', 8: '8',
    9: '9', 10: '10', 11: 'J', 12: 'Q', 13: 'K', 14: 'A'
  };

  const RANK_PLURALS = {
    2: 'Twos', 3: 'Threes', 4: 'Fours', 5: 'Fives', 6: 'Sixes',
    7: 'Sevens', 8: 'Eights', 9: 'Nines', 10: 'Tens', 11: 'Jacks',
    12: 'Queens', 13: 'Kings', 14: 'Aces'
  };

  const HAND_CATEGORIES = [
    'High Card',
    'One Pair',
    'Two Pair',
    'Three of a Kind',
    'Straight',
    'Flush',
    'Full House',
    'Four of a Kind',
    'Straight Flush',
    'Royal Flush'
  ];

  function evaluate5(cards, variant = 'NLH') {
    const isShort = variant === 'SHORT';
    const sorted = [...cards].sort((a, b) => b.rank - a.rank);
    const ranks = sorted.map(c => c.rank);
    const suits = sorted.map(c => c.suit);

    const isFlush = suits.every(s => s === suits[0]);

    let isStraight = false;
    let straightHigh = 0;
    const uniqueRanks = [...new Set(ranks)];
    if (uniqueRanks.length === 5) {
      if (uniqueRanks[0] - uniqueRanks[4] === 4) {
        isStraight = true;
        straightHigh = uniqueRanks[0];
      } else if (
        !isShort &&
        uniqueRanks[0] === 14 &&
        uniqueRanks[1] === 5 &&
        uniqueRanks[2] === 4 &&
        uniqueRanks[3] === 3 &&
        uniqueRanks[4] === 2
      ) {
        isStraight = true;
        straightHigh = 5;
      } else if (
        isShort &&
        uniqueRanks[0] === 14 &&
        uniqueRanks[1] === 9 &&
        uniqueRanks[2] === 8 &&
        uniqueRanks[3] === 7 &&
        uniqueRanks[4] === 6
      ) {
        isStraight = true;
        straightHigh = 9;
      }
    }

    const countsMap = new Map();
    for (const r of ranks) {
      countsMap.set(r, (countsMap.get(r) || 0) + 1);
    }
    const groups = [...countsMap.entries()].sort((a, b) => {
      if (b[1] !== a[1]) return b[1] - a[1];
      return b[0] - a[0];
    });

    let category = 0;
    let tiebreakers = [];
    let name = '';

    // In Short Deck (6+), Flush (rank 6) beats Full House (rank 5)
    const flushCat = isShort ? 6 : 5;
    const fullHouseCat = isShort ? 5 : 6;

    if (isFlush && isStraight) {
      if (straightHigh === 14) {
        category = 9;
        name = 'Royal Flush';
      } else {
        category = 8;
        name = `Straight Flush, ${RANK_NAMES[straightHigh]} High`;
      }
      tiebreakers = [straightHigh];
    } else if (groups[0][1] === 4) {
      category = 7;
      tiebreakers = [groups[0][0], groups[1][0]];
      name = `Four of a Kind, ${RANK_PLURALS[groups[0][0]]}`;
    } else if (groups[0][1] === 3 && groups[1][1] === 2) {
      category = fullHouseCat;
      tiebreakers = [groups[0][0], groups[1][0]];
      name = `Full House, ${RANK_PLURALS[groups[0][0]]} full of ${RANK_PLURALS[groups[1][0]]}`;
    } else if (isFlush) {
      category = flushCat;
      tiebreakers = ranks;
      name = `Flush, ${RANK_NAMES[ranks[0]]} High`;
    } else if (isStraight) {
      category = 4;
      tiebreakers = [straightHigh];
      name = `Straight, ${RANK_NAMES[straightHigh]} High`;
    } else if (groups[0][1] === 3) {
      category = 3;
      tiebreakers = [groups[0][0], groups[1][0], groups[2][0]];
      name = `Three of a Kind, ${RANK_PLURALS[groups[0][0]]}`;
    } else if (groups[0][1] === 2 && groups[1][1] === 2) {
      category = 2;
      tiebreakers = [groups[0][0], groups[1][0], groups[2][0]];
      name = `Two Pair, ${RANK_PLURALS[groups[0][0]]} & ${RANK_PLURALS[groups[1][0]]}`;
    } else if (groups[0][1] === 2) {
      category = 1;
      tiebreakers = [groups[0][0], groups[1][0], groups[2][0], groups[3][0]];
      name = `Pair of ${RANK_PLURALS[groups[0][0]]}`;
    } else {
      category = 0;
      tiebreakers = ranks;
      name = `High Card, ${RANK_NAMES[ranks[0]]}`;
    }

    let score = category * Math.pow(15, 5);
    for (let i = 0; i < tiebreakers.length; i++) {
      score += tiebreakers[i] * Math.pow(15, 4 - i);
    }

    return { score, category, name, tiebreakers, cards: sorted };
  }

  function evaluateBest(cards, variant = 'NLH') {
    if (!cards || cards.length < 5) {
      if (!cards || cards.length === 0) return { score: 0, category: 0, name: '', cards: [] };
      const sorted = [...cards].sort((a, b) => b.rank - a.rank);
      if (cards.length === 2 && sorted[0].rank === sorted[1].rank) {
        return { score: 1, category: 1, name: `Pocket ${RANK_PLURALS[sorted[0].rank]}`, cards: sorted };
      }
      return { score: 0, category: 0, name: `${RANK_NAMES[sorted[0].rank]} High`, cards: sorted };
    }

    if (cards.length === 5) return evaluate5(cards, variant);

    let best = null;
    const n = cards.length;
    for (let i = 0; i < n - 4; i++) {
      for (let j = i + 1; j < n - 3; j++) {
        for (let k = j + 1; k < n - 2; k++) {
          for (let l = k + 1; l < n - 1; l++) {
            for (let m = l + 1; m < n; m++) {
              const res = evaluate5([cards[i], cards[j], cards[k], cards[l], cards[m]], variant);
              if (!best || res.score > best.score) best = res;
            }
          }
        }
      }
    }
    return best;
  }

  /**
   * PLO4 Evaluator: MUST use exactly 2 hole cards + 3 community cards
   */
  function evaluatePLO(holeCards, boardCards) {
    if (!holeCards || holeCards.length < 2) return { score: 0, category: 0, name: '', cards: [] };
    if (!boardCards || boardCards.length < 3) {
      const sorted = [...holeCards].sort((a, b) => b.rank - a.rank);
      // Detect highest pair in hand pre-flop
      for (let i = 0; i < sorted.length - 1; i++) {
        if (sorted[i].rank === sorted[i + 1].rank) {
          return { score: 1, category: 1, name: `PLO4 • Pair of ${RANK_PLURALS[sorted[i].rank]}`, cards: sorted };
        }
      }
      return { score: 0, category: 0, name: `PLO4 • ${RANK_NAMES[sorted[0].rank]} High`, cards: sorted };
    }

    let best = null;
    const h = holeCards.length;
    const b = boardCards.length;
    for (let i = 0; i < h - 1; i++) {
      for (let j = i + 1; j < h; j++) {
        for (let k = 0; k < b - 2; k++) {
          for (let l = k + 1; l < b - 1; l++) {
            for (let m = l + 1; m < b; m++) {
              const res = evaluate5([holeCards[i], holeCards[j], boardCards[k], boardCards[l], boardCards[m]], 'PLO4');
              if (!best || res.score > best.score) best = res;
            }
          }
        }
      }
    }
    return best;
  }

  function evaluateHand(holeCards, boardCards, variant = 'NLH') {
    if (variant === 'PLO4') return evaluatePLO(holeCards, boardCards);
    return evaluateBest([...(holeCards || []), ...(boardCards || [])], variant);
  }

  function preflopStrength(holeCards, variant = 'NLH') {
    if (!holeCards || holeCards.length < 2) return 0.3;
    if (variant === 'PLO4' && holeCards.length >= 4) {
      // Take best 2-card combo + bonus for double-suited / connected
      let best = 0;
      for (let i = 0; i < holeCards.length - 1; i++) {
        for (let j = i + 1; j < holeCards.length; j++) {
          const s = pairStrength2(holeCards[i], holeCards[j]);
          if (s > best) best = s;
        }
      }
      const suits = holeCards.map(c => c.suit);
      const uniqueSuits = new Set(suits).size;
      if (uniqueSuits === 2) best += 0.08; // double-suited bonus
      return Math.max(0.1, Math.min(1.0, best));
    }
    return pairStrength2(holeCards[0], holeCards[1], variant === 'SHORT');
  }

  function pairStrength2(c1, c2, isShort = false) {
    const high = Math.max(c1.rank, c2.rank);
    const low = Math.min(c1.rank, c2.rank);
    const suited = c1.suit === c2.suit;
    const pair = high === low;
    const gap = high - low;

    let score = 0;
    if (pair) {
      score = (isShort ? 0.58 : 0.52) + (high / 14) * (isShort ? 0.42 : 0.48);
    } else {
      score = (high * 1.4 + low) / 34;
      if (suited) score += 0.06;
      if (gap === 1) score += 0.04;
      else if (gap === 2) score += 0.02;
      else if (gap > 4) score -= 0.05;
    }
    return Math.max(0.05, Math.min(1.0, score));
  }

  global.PokerEvaluator = {
    evaluate5,
    evaluateBest,
    evaluatePLO,
    evaluateHand,
    preflopStrength,
    RANK_NAMES,
    HAND_CATEGORIES
  };
})(window);
