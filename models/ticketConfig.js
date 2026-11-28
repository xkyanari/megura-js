module.exports = (sequelize, DataTypes) => {
	const TicketConfig = sequelize.define(
		'TicketConfig',
		{
			guildID: {
				type: DataTypes.STRING,
				primaryKey: true,
			},
			staffRoleID: {
				type: DataTypes.STRING,
				allowNull: false,
			},
			
			categoryID: DataTypes.STRING,
		},
		{
			freezeTableName: true,
			timestamps: true,
		},
	);

	return TicketConfig;
};
