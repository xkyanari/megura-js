const {
	ActionRowBuilder,
	ButtonBuilder,
	ButtonStyle,
	EmbedBuilder,
	ModalBuilder,
	PermissionFlagsBits,
	TextInputBuilder,
	TextInputStyle,
	userMention,
} = require('discord.js');
const { Form, FormField } = require('../src/db');




const MAX_FIELDS = 5;

const MAX_ANSWER = 1024;

const findForm = (id, guildID) => Form.findOne({ where: { id, guildID } });

const formFields = (formId) => FormField.findAll({ where: { formId }, order: [['id', 'ASC']] });

const inputId = (field) => `f${field.id}`;

const buildModal = (form, fields) => new ModalBuilder()
	.setCustomId(`form-submit:${form.id}`)
	.setTitle(form.title)
	.addComponents(fields.map((field) => {
		const input = new TextInputBuilder()
			.setCustomId(inputId(field))
			.setLabel(field.label)
			.setStyle(field.style === 'paragraph' ? TextInputStyle.Paragraph : TextInputStyle.Short)
			.setRequired(field.required)
			.setMaxLength(MAX_ANSWER);
		if (field.placeholder) input.setPlaceholder(field.placeholder);
		return new ActionRowBuilder().addComponents(input);
	}));

const fillButton = (form) => new ActionRowBuilder().addComponents(
	new ButtonBuilder()
		.setCustomId(`form-open:${form.id}`)
		.setEmoji('📝')
		.setLabel('Fill in')
		.setStyle(ButtonStyle.Primary),
);

const formEmbed = (form) => new EmbedBuilder()
	.setTitle(form.title)
	.setColor(0xcd7f32)
	.setDescription(form.description || 'Click **Fill in** to answer.');


const answerFor = (fields, field) => {
	try {
		return fields.getTextInputValue(inputId(field));
	}
	catch {
		return null;
	}
};

const submissionEmbed = (form, fields, answers, user) => new EmbedBuilder()
	.setTitle(form.title)
	.setColor(0xcd7f32)
	.setAuthor({ name: user.tag ?? user.username, iconURL: user.displayAvatarURL?.() })
	.setDescription(`Submitted by ${userMention(user.id)}`)
	.addFields(fields.map((field) => ({
		name: field.label,
		value: answerFor(answers, field)?.trim() || '*No answer*',
	})))
	.setFooter({ text: `Form #${form.id} · User ID ${user.id}` })
	.setTimestamp();


const canPostIn = (channel, guild) => Boolean(channel.permissionsFor(guild.members.me)?.has([
	PermissionFlagsBits.ViewChannel,
	PermissionFlagsBits.SendMessages,
	PermissionFlagsBits.EmbedLinks,
]));

const fetchFormMessage = async (client, form) => {
	if (!form.channelID || !form.messageID) return null;
	const channel = await client.channels.fetch(form.channelID).catch(() => null);
	return channel ? channel.messages.fetch(form.messageID).catch(() => null) : null;
};


const submitForm = async (interaction, formId) => {
	const { guild, client, user } = interaction;
	const form = await findForm(formId, guild.id);
	const fields = form ? await formFields(form.id) : [];
	if (!fields.length) return { ok: false, reason: 'gone' };

	const channel = await client.channels.fetch(form.responseChannelID).catch(() => null);
	if (!channel) return { ok: false, reason: 'no channel' };

	await channel.send({
		embeds: [submissionEmbed(form, fields, interaction.fields, user)],
		allowedMentions: { parse: [] },
	});
	return { ok: true, form };
};

module.exports = {
	MAX_FIELDS,
	MAX_ANSWER,
	findForm,
	formFields,
	buildModal,
	fillButton,
	formEmbed,
	submissionEmbed,
	canPostIn,
	fetchFormMessage,
	submitForm,
};
