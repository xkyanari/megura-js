const { sequelize, Player, Item, Shop, moveIura } = require('../src/db');



const SELL_SHARE = 0.4;

const sellPrice = (price) => Math.max(Math.floor(price * SELL_SHARE), 1);


const sellItem = (accountID, itemID, amount) => {
	if (!Number.isSafeInteger(amount) || amount < 1) return Promise.resolve({ ok: false, reason: 'amount' });

	return sequelize.transaction(async (transaction) => {
		await Player.findByPk(accountID, { transaction, lock: transaction.LOCK.UPDATE });
		
		const shopItem = await Shop.findOne({ where: { item_ID: itemID, guildID: null }, transaction });
		if (!shopItem) return { ok: false, reason: 'not found' };

		const item = await Item.findOne({
			where: { accountID, itemName: shopItem.itemName },
			transaction,
			lock: transaction.LOCK.UPDATE,
		});
		if (!item || item.quantity < amount) return { ok: false, reason: 'not enough' };

		const total = sellPrice(shopItem.price) * amount;
		const quantity = item.quantity - amount;
		
		await item.update({ quantity, ...(quantity + item.equippedAmount === 0 ? { upgradeLevel: 0 } : {}) }, { transaction });
		await moveIura(accountID, null, 'wallet', total, transaction);
		await Player.increment({ iuraEarned: total, itemsTraded: amount }, { where: { accountID }, transaction });
		return { ok: true, itemName: shopItem.itemName, total };
	});
};

module.exports = { SELL_SHARE, sellPrice, sellItem };
