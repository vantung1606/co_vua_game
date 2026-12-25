import { EconomyError, MATCH_REWARDS } from '../modules/economy.js';

const SHORTAGE = {
  gold: 'Không đủ vàng để mua vật phẩm này.',
  gem: 'Không đủ ngọc để mua vật phẩm này.',
};

/**
 * Apply one signed amount to a wallet and record it. Must run inside a repository
 * transaction: the wallet row lock is taken first, so retries and parallel
 * requests for the same player are processed one at a time.
 */
export async function postLedgerEntry(session, { userId, currency = 'gold', amount, txType, refId = null, idempotencyKey }) {
  const wallet = await session.lockWallet(userId);
  const existing = await session.findTransaction(userId, idempotencyKey);
  if (existing) return { duplicate: true, tx: existing };
  const next = wallet[currency] + amount;
  if (next < 0) throw new EconomyError('INSUFFICIENT_BALANCE', SHORTAGE[currency], 409);
  await session.setBalance(userId, currency, next);
  const tx = await session.insertTransaction({
    userId, currency, amount, balanceAfter: next, txType, refId, idempotencyKey,
  });
  return { duplicate: false, tx };
}

/** Server-authoritative match reward, paid once per match_history row and account. */
export async function rewardMatchPlayers(session, { room, matchId }) {
  const outcomeFor = (color) => (!room.winnerColor ? 'draw' : room.winnerColor === color ? 'win' : 'loss');
  for (const [playerId, color] of [[room.whitePlayerId, 'w'], [room.blackPlayerId, 'b']]) {
    if (!playerId) continue;
    const userId = await session.findUserIdByPlayer(playerId);
    if (!userId) continue;
    const outcome = outcomeFor(color);
    await postLedgerEntry(session, {
      userId,
      amount: MATCH_REWARDS[outcome],
      txType: `match_${outcome}`,
      refId: `${room.code}#${matchId}`,
      idempotencyKey: `match_reward:${matchId}:${userId}`,
    });
  }
}
