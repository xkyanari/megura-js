module.exports = (sequelize, DataTypes) => {
	
	const FactionContribution = sequelize.define(
		'FactionContribution',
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
			accountID: {
				type: DataTypes.INTEGER,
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
			points: {
				type: DataTypes.INTEGER,
				allowNull: false,
				defaultValue: 0,
			},
		},
		{
			freezeTableName: true,
			timestamps: true,
			indexes: [{ unique: true, fields: ['guildID', 'weekKey', 'accountID', 'faction'] }],
		},
	);

	return FactionContribution;
};
