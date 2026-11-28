

const { EmbedBuilder } = require('discord.js');
const fs = require('fs').promises;


const featuresPath = () => process.env.FEATURES_FILE || 'assets/features.json';

const getFeaturesFromFile = async () => {
	const data = await fs.readFile(featuresPath(), 'utf8');
	const features = JSON.parse(data);
	return features;
};


const isFeatureEnabled = async (version, featureName) => {
	const features = await getFeaturesFromFile();
	return !!features.free?.[featureName];
};

const validateFeature = async (interaction, version, featureName) => {
	const features = await getFeaturesFromFile();

	if (!features.free) {
		throw new Error(`Invalid version '${version}' passed to checkFeature.`);
	}

	const featureCheck = !!features.free[featureName];

	if (!featureCheck) {
		const embed = new EmbedBuilder().setColor('Red').setTitle('Oops!').setDescription(`
		Sorry, this feature is not available in your current version.
		Please upgrade to access this feature or join our [Support Server](https://discord.gg/X9eEW6yuhq) if this is an error. Thanks!`);
		
		if (interaction.deferred || interaction.replied) await interaction.editReply({ embeds: [embed] });
		else await interaction.reply({ embeds: [embed], flags: 64 });
		return false;
	}

	return true;
};

module.exports = {
	validateFeature,
	isFeatureEnabled,
};
