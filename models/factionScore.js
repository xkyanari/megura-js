module.exports = (sequelize, DataTypes) => {
	
	const FactionScore = sequelize.define(
		'FactionScore',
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
			
			faction: {
				type: DataTypes.STRING(32),
				allowNull: false,
			},
			
			weekKey: {
				type: DataTypes.STRING(16),
				allowNull: false,
			},
			score: {
				type: DataTypes.INTEGER,
				allowNull: false,
				defaultValue: 0,
			},
		},
		{
			freezeTableName: true,
			timestamps: true,
			indexes: [{ unique: true, fields: ['guildID', 'faction', 'weekKey'] }],
		},
	);

	return FactionScore;
};
