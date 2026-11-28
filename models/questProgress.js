module.exports = (sequelize, DataTypes) => {
	
	const QuestProgress = sequelize.define(
		'QuestProgress',
		{
			id: {
				type: DataTypes.INTEGER,
				autoIncrement: true,
				primaryKey: true,
			},
			accountID: {
				type: DataTypes.INTEGER,
				allowNull: false,
			},
			
			periodKey: {
				type: DataTypes.STRING(16),
				allowNull: false,
			},
			objective: {
				type: DataTypes.STRING(32),
				allowNull: false,
			},
			progress: {
				type: DataTypes.INTEGER,
				allowNull: false,
				defaultValue: 0,
			},
			completed: {
				type: DataTypes.BOOLEAN,
				allowNull: false,
				defaultValue: false,
			},
		},
		{
			freezeTableName: true,
			timestamps: true,
			indexes: [{ unique: true, fields: ['accountID', 'periodKey', 'objective'] }],
		},
	);

	return QuestProgress;
};
