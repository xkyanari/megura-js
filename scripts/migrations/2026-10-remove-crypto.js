

const { ensureTable, isApplied } = require('../migrate');
const { sequelize, Shop } = require('../../src/db');

const NAME = '2026-10-remove-crypto';
const PLAYER_COLUMNS = ['linked', 'walletAddress', 'contractAddress', 'tokenID'];
const OLD_CATEGORIES = ['whitelist', 'nfts', 'crypto'];

const migrate = async ({ dryRun = false, log = console.log } = {}) => {
	
	if (await isApplied(sequelize, NAME)) {
		log(`${NAME} has already been applied.`);
		return;
	}

	const existing = Object.keys(await sequelize.getQueryInterface().describeTable('Player'));
	const columns = PLAYER_COLUMNS.filter((column) => existing.includes(column));
	const items = await Shop.count({ where: { category: OLD_CATEGORIES } });
	log(`Drop Player columns: ${columns.join(', ') || 'none left'}`);
	log(`Move ${items} shop item(s) from ${OLD_CATEGORIES.join('/')} to digital`);
	if (dryRun) return;

	
	for (const column of columns) await sequelize.getQueryInterface().removeColumn('Player', column);
	await ensureTable(sequelize);
	await sequelize.transaction(async (transaction) => {
		await Shop.update({ category: 'digital' }, { where: { category: OLD_CATEGORIES }, transaction });
		await sequelize.query('INSERT INTO `_migrations` (`name`, `appliedAt`) VALUES (?, NOW())', { replacements: [NAME], transaction });
	});
};

if (require.main === module) {
	migrate({ dryRun: process.argv.includes('--dry-run') })
		.catch((error) => {
			console.error(error);
			process.exitCode = 1;
		})
		.finally(() => sequelize.close());
}

module.exports = { migrate, PLAYER_COLUMNS };
