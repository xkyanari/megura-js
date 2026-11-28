const { sequelize, Brawl, Player, moveIura, escrowOres, releaseOres } = require('../src/db');
const { isTestMode } = require('../src/vars');



const escrow = !isTestMode;

const findAccount = (discordID, guildID, transaction) =>
	Player.findOne({ where: { discordID, guildID }, attributes: ['accountID'], transaction });


const takeStake = async (currency, discordID, guildID, amount, transaction) => {
	if (currency === 'ores') return escrowOres(discordID, guildID, amount, transaction);
	const player = await findAccount(discordID, guildID, transaction);
	if (!player) throw new Error('insufficient funds');
	await moveIura(player.accountID, 'wallet', null, amount, transaction);
};


const payOut = async (currency, discordID, guildID, amount, transaction) => {
	if (currency === 'ores') return releaseOres(discordID, guildID, amount, transaction);
	const player = await findAccount(discordID, guildID, transaction);
	if (!player) return false;
	try {
		await moveIura(player.accountID, null, 'wallet', amount, transaction);
	}
	catch (error) {
		if (error.message === 'account not found') return false;
		throw error;
	}
	return true;
};



const openBrawl = async ({ listingId, challengerId, guildID, wager }) => {
	return sequelize.transaction(async (transaction) => {
		if (await Brawl.count({ where: { listingId }, transaction })) {
			throw new Error('duplicate listing');
		}
		if (escrow) await takeStake('iura', challengerId, guildID, wager, transaction);
		await Brawl.create({ listingId, challengerId, wager, currency: 'iura', status: 'pending' }, { transaction });
	});
};

const lockBrawl = (listingId, transaction) =>
	Brawl.findOne({ where: { listingId }, transaction, lock: transaction.LOCK.UPDATE });



const acceptBrawl = async (listingId, acceptorId, guildID) => {
	return sequelize.transaction(async (transaction) => {
		const brawl = await lockBrawl(listingId, transaction);

		if (!brawl || brawl.status !== 'pending') return { ok: false, reason: 'not open' };
		if (brawl.acceptorId) return { ok: false, reason: 'taken' };
		if (brawl.challengerId === acceptorId) return { ok: false, reason: 'self' };

		if (escrow) {
			try {
				await takeStake(brawl.currency, acceptorId, guildID, brawl.wager, transaction);
			}
			catch (error) {
				if (error.message === 'insufficient funds') return { ok: false, reason: 'insufficient funds' };
				throw error;
			}
		}

		brawl.acceptorId = acceptorId;
		await brawl.save({ transaction });
		return { ok: true, brawl };
	});
};


const expireBrawl = async (listingId, guildID) => {
	return sequelize.transaction(async (transaction) => {
		const brawl = await lockBrawl(listingId, transaction);
		if (!brawl || brawl.status !== 'pending' || brawl.acceptorId) return false;

		brawl.status = 'expired';
		await brawl.save({ transaction });
		if (escrow) await payOut(brawl.currency, brawl.challengerId, guildID, brawl.wager, transaction);
		return true;
	});
};


const settleBrawl = async (listingId, guildID, winnerId) => {
	return sequelize.transaction(async (transaction) => {
		const brawl = await lockBrawl(listingId, transaction);
		if (!brawl || brawl.status !== 'pending' || !brawl.acceptorId) return false;

		const { challengerId, acceptorId, wager, currency } = brawl;

		brawl.status = 'completed';
		brawl.outcome = winnerId === challengerId ? 'challenger_win'
			: winnerId === acceptorId ? 'acceptor_win'
				: 'draw';
		await brawl.save({ transaction });

		if (escrow) {
			if (brawl.outcome === 'draw') {
				await payOut(currency, challengerId, guildID, wager, transaction);
				await payOut(currency, acceptorId, guildID, wager, transaction);
			}
			else {
				await payOut(currency, winnerId, guildID, wager * 2, transaction);
			}
		}
		return true;
	});
};


const BRAWL_EXPIRY = 10 * 60 * 1000;
const BRAWL_SETTLE_TIMEOUT = 30 * 60 * 1000;


const processBrawlJob = async ({ type, listingId, guildID }) => {
	if (type === 'expire') return expireBrawl(listingId, guildID);
	if (type === 'settle') return settleBrawl(listingId, guildID, null);
	throw new Error(`Unknown brawl job: ${type}`);
};

module.exports = {
	openBrawl,
	acceptBrawl,
	expireBrawl,
	settleBrawl,
	processBrawlJob,
	BRAWL_EXPIRY,
	BRAWL_SETTLE_TIMEOUT,
};
