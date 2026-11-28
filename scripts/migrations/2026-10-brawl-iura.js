

const { DataTypes } = require('sequelize');
const { ensureTable, isApplied } = require('../migrate');
const { sequelize } = require('../../src/db');

const NAME = '2026-10-brawl-iura';

const migrate = async ({ dryRun = false, log = console.log } = {}) => {
	
	if (await isApplied(sequelize, NAME)) {
		log(`${NAME} has already been applied.`);
		return;
	}

	const queryInterface = sequelize.getQueryInterface();
	const hasColumn = 'currency' in await queryInterface.describeTable('Brawl');
	const [[{ count }]] = await sequelize.query('SELECT COUNT(*) AS count FROM `Brawl`');
	log(hasColumn ? 'Brawl.currency already exists' : `Add Brawl.currency and mark ${count} existing brawl(s) as ores`);
	if (dryRun) return;

	
	
	
	
	const column = (defaultValue) => ({ type: DataTypes.ENUM('iura', 'ores'), allowNull: false, defaultValue });
	if (!hasColumn) await queryInterface.addColumn('Brawl', 'currency', column('ores'));
	await queryInterface.changeColumn('Brawl', 'currency', column('iura'));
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

module.exports = { migrate };
