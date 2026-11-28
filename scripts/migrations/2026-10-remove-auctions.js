

const { ensureTable, isApplied } = require('../migrate');
const { sequelize } = require('../../src/db');

const NAME = '2026-10-remove-auctions';

const TABLES = ['Bid', 'Auction', 'AuctionClosure', 'AuctionItem', 'User'];
const GUILD_COLUMNS = ['auctionChannelID', 'auctionwebhookId', 'auctionwebhookToken'];

const migrate = async ({ dryRun = false, log = console.log } = {}) => {
	
	if (await isApplied(sequelize, NAME)) {
		log(`${NAME} has already been applied.`);
		return;
	}

	const queryInterface = sequelize.getQueryInterface();
	const [rows] = await sequelize.query('SELECT table_name AS name FROM information_schema.tables WHERE table_schema = DATABASE()');
	const existingTables = new Set(rows.map((row) => row.name));
	const tables = TABLES.filter((table) => existingTables.has(table));
	const guildColumns = Object.keys(await queryInterface.describeTable('Guild'));
	const columns = GUILD_COLUMNS.filter((column) => guildColumns.includes(column));
	log(`Drop tables: ${tables.join(', ') || 'none left'}`);
	log(`Drop Guild columns: ${columns.join(', ') || 'none left'}`);
	if (dryRun) return;

	
	for (const table of tables) await queryInterface.dropTable(table);
	for (const column of columns) await queryInterface.removeColumn('Guild', column);
	await ensureTable(sequelize);
	await sequelize.query('INSERT INTO `_migrations` (`name`, `appliedAt`) VALUES (?, NOW())', { replacements: [NAME] });
};

if (require.main === module) {
	migrate({ dryRun: process.argv.includes('--dry-run') })
		.catch((error) => {
			console.error(error);
			process.exitCode = 1;
		})
		.finally(() => sequelize.close());
}

module.exports = { migrate, TABLES, GUILD_COLUMNS };
