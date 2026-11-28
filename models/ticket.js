module.exports = (sequelize, DataTypes) => {
	const Ticket = sequelize.define(
		'Ticket',
		{
			id: {
				type: DataTypes.INTEGER,
				autoIncrement: true,
				primaryKey: true,
			},
			guildID: {
				type: DataTypes.STRING,
				allowNull: false,
			},
			channelID: DataTypes.STRING,
			openerID: {
				type: DataTypes.STRING,
				allowNull: false,
			},
			status: {
				type: DataTypes.ENUM('open', 'closed'),
				allowNull: false,
				defaultValue: 'open',
			},
			
			
			
			openSlot: {
				type: DataTypes.STRING(8),
				defaultValue: 'open',
			},
			closedBy: DataTypes.STRING,
			closedAt: DataTypes.DATE,
		},
		{
			freezeTableName: true,
			timestamps: true,
			indexes: [
				{ unique: true, fields: ['guildID', 'openerID', 'openSlot'] },
				{ fields: ['channelID'] },
			],
		},
	);

	return Ticket;
};
