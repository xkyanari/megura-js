module.exports = (sequelize, DataTypes) => {
	const Form = sequelize.define(
		'Form',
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
			
			title: {
				type: DataTypes.STRING(45),
				allowNull: false,
			},
			description: DataTypes.STRING(1024),
			
			responseChannelID: {
				type: DataTypes.STRING,
				allowNull: false,
			},
			
			channelID: DataTypes.STRING,
			messageID: DataTypes.STRING,
		},
		{
			freezeTableName: true,
			timestamps: true,
			indexes: [{ fields: ['guildID'] }],
		},
	);

	return Form;
};
