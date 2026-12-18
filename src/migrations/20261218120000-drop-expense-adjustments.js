"use strict";

/**
 * Expense adjustments were removed from the product. Drop the table.
 * down() recreates it empty (same shape as init-schema); old rows are not
 * restored.
 */
/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    await queryInterface.dropTable("expense_adjustments");
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.createTable("expense_adjustments", {
      id: {
        type: Sequelize.INTEGER,
        primaryKey: true,
        autoIncrement: true,
        allowNull: false,
      },
      expense_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: "expenses", key: "id" },
        onDelete: "CASCADE",
      },
      trip_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: "trips", key: "id" },
      },
      created_by: { type: Sequelize.INTEGER, allowNull: false },
      amount: { type: Sequelize.BIGINT, allowNull: false },
      reason: { type: Sequelize.STRING(500), allowNull: false },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
    });
  },
};
