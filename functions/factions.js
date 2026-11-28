const { Op } = require('sequelize');
const { sequelize, FactionScore, FactionContribution } = require('../src/db');
const { wanderer } = require('../src/vars');
const { weekKey, previousWeekKey } = require('./period');



const FACTIONS = ['Margaretha', 'Cerberon'];
const RIVAL_DAMAGE_BONUS = 0.15;


const playerFaction = (player, guild) => {
	const name = player.faction?.trim().toLowerCase();
	if (!name) return null;
	if (guild?.margarethaName && name === guild.margarethaName.trim().toLowerCase()) return 'Margaretha';
	if (guild?.cerberonName && name === guild.cerberonName.trim().toLowerCase()) return 'Cerberon';
	return FACTIONS.find((faction) => faction.toLowerCase() === name) ?? null;
};


const hasRole = (member, roleID) => Boolean(roleID) && (member.roles?.cache?.has?.(roleID) ?? (Array.isArray(member.roles) && member.roles.includes(roleID)));


const syncFaction = async (player, guild, member) => {
	if (!member?.roles || !guild?.margarethaID || !guild?.cerberonID) return playerFaction(player, guild);
	let name = wanderer;
	if (hasRole(member, guild.margarethaID)) name = guild.margarethaName || 'Margaretha';
	else if (hasRole(member, guild.cerberonID)) name = guild.cerberonName || 'Cerberon';
	if (player.faction !== name) await player.update({ faction: name });
	return playerFaction(player, guild);
};

const isRival = (faction, monsterFaction) =>
	Boolean(faction && FACTIONS.includes(monsterFaction) && faction !== monsterFaction);


const factionLabel = (faction, guild) =>
	(faction === 'Margaretha' ? guild?.margarethaName : guild?.cerberonName) || faction;


const addFactionPoint = (guildID, faction, now = Date.now(), accountID = null) => sequelize.transaction(async (transaction) => {
	const week = weekKey(now);
	await sequelize.query(
		'INSERT INTO `FactionScore` (`guildID`, `faction`, `weekKey`, `score`, `createdAt`, `updatedAt`) VALUES (?, ?, ?, 1, NOW(), NOW()) '
		+ 'ON DUPLICATE KEY UPDATE `score` = `score` + 1, `updatedAt` = NOW()',
		{ replacements: [guildID, faction, week], transaction },
	);
	if (accountID) {
		await sequelize.query(
			'INSERT INTO `FactionContribution` (`guildID`, `accountID`, `faction`, `weekKey`, `points`, `createdAt`, `updatedAt`) VALUES (?, ?, ?, ?, 1, NOW(), NOW()) '
			+ 'ON DUPLICATE KEY UPDATE `points` = `points` + 1, `updatedAt` = NOW()',
			{ replacements: [guildID, accountID, faction, week], transaction },
		);
	}
});


const pointsThisWeek = async (guildID, accountID, now = Date.now()) =>
	(await FactionContribution.sum('points', { where: { guildID, accountID, weekKey: weekKey(now) } })) ?? 0;


const standings = async (guildID, now = Date.now()) => {
	const keys = { thisWeek: weekKey(now), lastWeek: previousWeekKey(now) };
	const rows = await FactionScore.findAll({ where: { guildID, weekKey: { [Op.in]: Object.values(keys) } } });
	const table = (key) => Object.fromEntries(FACTIONS.map((faction) =>
		[faction, rows.find((row) => row.weekKey === key && row.faction === faction)?.score ?? 0]));
	return { thisWeek: table(keys.thisWeek), lastWeek: table(keys.lastWeek) };
};

module.exports = { FACTIONS, RIVAL_DAMAGE_BONUS, playerFaction, syncFaction, isRival, factionLabel, addFactionPoint, pointsThisWeek, standings };
