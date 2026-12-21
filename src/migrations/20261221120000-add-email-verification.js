"use strict";

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    const transaction = await queryInterface.sequelize.transaction();
    try {
      await queryInterface.addColumn(
        "users",
        "email_verified_at",
        { type: Sequelize.DATE, allowNull: true },
        { transaction }
      );

      // Accounts created before verification existed stay able to log in.
      await queryInterface.sequelize.query(
        `UPDATE users SET email_verified_at = "createdAt" WHERE email_verified_at IS NULL`,
        { transaction }
      );

      // One active code per user; a resend overwrites the row.
      await queryInterface.createTable(
        "email_verification_codes",
        {
          id: {
            type: Sequelize.INTEGER,
            primaryKey: true,
            autoIncrement: true,
            allowNull: false,
          },
          user_id: {
            type: Sequelize.INTEGER,
            allowNull: false,
            unique: true,
            references: { model: "users", key: "id" },
            onDelete: "CASCADE",
          },
          code_hash: { type: Sequelize.STRING(64), allowNull: false },
          expires_at: { type: Sequelize.DATE, allowNull: false },
          attempts: {
            type: Sequelize.INTEGER,
            allowNull: false,
            defaultValue: 0,
          },
          last_sent_at: { type: Sequelize.DATE, allowNull: false },
          created_at: { type: Sequelize.DATE, allowNull: false },
          updated_at: { type: Sequelize.DATE, allowNull: false },
        },
        { transaction }
      );

      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  },

  async down(queryInterface) {
    await queryInterface.dropTable("email_verification_codes");
    await queryInterface.removeColumn("users", "email_verified_at");
  },
};
