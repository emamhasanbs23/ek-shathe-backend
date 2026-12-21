"use strict";

/**
 * email_verification_codes → otp_codes with a `purpose`, so the same table
 * holds signup verification and password-reset codes (one active code per
 * user per purpose).
 *
 * @type {import('sequelize-cli').Migration}
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    const transaction = await queryInterface.sequelize.transaction();
    try {
      await queryInterface.renameTable(
        "email_verification_codes",
        "otp_codes",
        {
          transaction,
        }
      );
      await queryInterface.addColumn(
        "otp_codes",
        "purpose",
        {
          type: Sequelize.STRING(30),
          allowNull: false,
          defaultValue: "VERIFY_EMAIL",
        },
        { transaction }
      );
      // Unique per user → unique per (user, purpose).
      await queryInterface.sequelize.query(
        "ALTER TABLE otp_codes DROP CONSTRAINT IF EXISTS email_verification_codes_user_id_key",
        { transaction }
      );
      await queryInterface.addIndex("otp_codes", ["user_id", "purpose"], {
        unique: true,
        name: "otp_codes_user_id_purpose_key",
        transaction,
      });
      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  },

  async down(queryInterface) {
    const transaction = await queryInterface.sequelize.transaction();
    try {
      await queryInterface.bulkDelete(
        "otp_codes",
        { purpose: "RESET_PASSWORD" },
        { transaction }
      );
      await queryInterface.removeIndex(
        "otp_codes",
        "otp_codes_user_id_purpose_key",
        { transaction }
      );
      await queryInterface.removeColumn("otp_codes", "purpose", {
        transaction,
      });
      await queryInterface.renameTable(
        "otp_codes",
        "email_verification_codes",
        {
          transaction,
        }
      );
      await queryInterface.addConstraint("email_verification_codes", {
        fields: ["user_id"],
        type: "unique",
        name: "email_verification_codes_user_id_key",
        transaction,
      });
      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  },
};
