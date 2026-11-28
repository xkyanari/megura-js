const { REST } = require('@discordjs/rest');
const { Routes } = require('discord-api-types/v9');
const fs = require('fs');
const path = require('node:path');
const config = require('./config.json');

const token = process.env.DISCORD_TOKEN || config.token;
const clientId = process.env.DISCORD_CLIENT_ID || config.clientId;
const guildId = process.env.DISCORD_GUILD_ID || config.guildId;


const guildOnly = process.argv.includes('--guild');


const collectCommands = () => fs
	.readdirSync(path.join(__dirname, 'commands', 'slash-commands'))
	.filter((file) => file.endsWith('.js'))
	.flatMap((file) => {
		const command = require(`./commands/slash-commands/${file}`);
		if (!('data' in command)) {
			console.log(`[WARNING] The slash command at ${file} is missing a required "data" property.`);
			return [];
		}
		
		if (command.isEnabled && !command.isEnabled()) return [];
		
		return [{ ...command.data.toJSON(), dm_permission: Boolean(command.dm) }];
	});

const deploy = async () => {
	const commands = collectCommands();
	const rest = new REST({ version: '9' }).setToken(token);

	try {
		console.log(
			`Started refreshing ${commands.length} application (/) commands.`,
		);

		await rest.put(
			guildOnly
				? Routes.applicationGuildCommands(clientId, guildId)
				: Routes.applicationCommands(clientId),
			{ body: commands },
		);

		
		

		
		
		
		
		
		

		
		
		
		

		
		
		
		
		

		
		
		
		

		console.log(
			`Successfully reloaded ${commands.length} application (/) commands.`,
		);
	}
	catch (error) {
		console.error(error);
		process.exitCode = 1;
	}
};



if (require.main === module) deploy().finally(() => process.exit());

module.exports = { collectCommands };
