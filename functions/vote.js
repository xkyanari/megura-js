const { Player } = require('../src/db');

const VOTE_REWARD = 50;


const voteWebhook = async (id, votes = 1) => {
	const player = await Player.findOne({
		where: { discordID: id },
		order: [['accountID', 'ASC']],
	});

	if (!player) return;

	await player.addIura(VOTE_REWARD * votes);
};

module.exports = { voteWebhook };
