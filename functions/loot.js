const { Op } = require('sequelize');
const { sequelize, Player, Item, Shop } = require('../src/db');
const lootTable = require('../assets/loot_db.json');
const CRAFTED = new Set(require('../assets/recipes.json').map((recipe) => recipe.item_ID));



const DROP_CHANCE = 0.3;
const FALLBACK_CATEGORIES = ['miscellaneous', 'consumables'];


const pickWeighted = (entries, weight, random) => {
	const total = entries.reduce((sum, entry) => sum + weight(entry), 0);
	let roll = random() * total;
	for (const entry of entries) {
		roll -= weight(entry);
		if (roll < 0) return entry;
	}
	return entries[entries.length - 1];
};


const dropPool = async (monsterName, level) => {
	const listed = lootTable.find((entry) => entry.monsterName === monsterName)?.loot;
	if (listed?.length) {
		const items = await Shop.findAll({ where: { guildID: null, itemName: listed } });
		if (items.length) return items;
	}
	const items = await Shop.findAll({
		where: { guildID: null, category: FALLBACK_CATEGORIES, level: { [Op.lte]: level } },
	});
	
	return items.filter((item) => !CRAFTED.has(item.item_ID));
};


const rollLoot = async (player, monsterName, { random = Math.random, guaranteed = false } = {}) => {
	if (!guaranteed && random() >= DROP_CHANCE) return null;

	const pool = await dropPool(monsterName, player.level);
	if (!pool.length) return null;

	const item = pickWeighted(pool, (entry) => 1 / Math.max(entry.price ?? 1, 1), random);
	await player.addItem(item.itemName, 1);
	await player.increment({ itemsEarned: 1 });
	return item.itemName;
};


const consumeItem = (accountID, itemName) => sequelize.transaction(async (transaction) => {
	await Player.findByPk(accountID, { transaction, lock: transaction.LOCK.UPDATE });
	const item = await Item.findOne({ where: { accountID, itemName }, transaction, lock: transaction.LOCK.UPDATE });
	if (!item || item.quantity < 1) return false;
	await item.update({ quantity: item.quantity - 1 }, { transaction });
	return true;
});


const loadConsumables = async (accountID) => {
	const owned = await Item.findAll({ where: { accountID, quantity: { [Op.gt]: 0 } } });
	if (!owned.length) return [];
	const shopItems = await Shop.findAll({
		where: { guildID: null, category: 'consumables', itemName: owned.map((item) => item.itemName) },
	});
	return shopItems
		.sort((a, b) => b.totalHealth - a.totalHealth || a.price - b.price)
		.map((shopItem) => ({
			itemName: shopItem.itemName,
			totalHealth: shopItem.totalHealth,
			totalAttack: shopItem.totalAttack,
			totalDefense: shopItem.totalDefense,
			consume: () => consumeItem(accountID, shopItem.itemName),
		}));
};

module.exports = { DROP_CHANCE, rollLoot, consumeItem, loadConsumables, pickWeighted };
