"use strict";

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable("trip_invitations", {
      id: {
        type: Sequelize.INTEGER,
        primaryKey: true,
        autoIncrement: true,
        allowNull: false,
      },
      trip_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: "trips", key: "id" },
        onDelete: "CASCADE",
      },
      invited_user_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: "users", key: "id" },
        onDelete: "CASCADE",
      },
      invited_by: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: "users", key: "id" },
        onDelete: "CASCADE",
      },
      // PENDING | ACCEPTED | DECLINED | CANCELLED
      status: {
        type: Sequelize.STRING(30),
        allowNull: false,
        defaultValue: "PENDING",
      },
      decided_at: { type: Sequelize.DATE, allowNull: true },
      created_at: { type: Sequelize.DATE, allowNull: false },
      updated_at: { type: Sequelize.DATE, allowNull: false },
    });

    // At most one open invitation per (trip, user); history rows are kept.
    await queryInterface.addIndex(
      "trip_invitations",
      ["trip_id", "invited_user_id"],
      {
        unique: true,
        where: { status: "PENDING" },
        name: "trip_invitations_pending_trip_user_key",
      }
    );
    // "Invitations waiting for me" lookups.
    await queryInterface.addIndex(
      "trip_invitations",
      ["invited_user_id", "status"],
      { name: "trip_invitations_user_status_idx" }
    );
  },

  async down(queryInterface) {
    await queryInterface.dropTable("trip_invitations");
  },
};
