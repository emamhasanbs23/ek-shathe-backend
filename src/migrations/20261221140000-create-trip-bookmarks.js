"use strict";

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable("trip_bookmarks", {
      id: {
        type: Sequelize.INTEGER,
        primaryKey: true,
        autoIncrement: true,
        allowNull: false,
      },
      user_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: "users", key: "id" },
        onDelete: "CASCADE",
      },
      trip_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: "trips", key: "id" },
        onDelete: "CASCADE",
      },
      created_at: { type: Sequelize.DATE, allowNull: false },
      updated_at: { type: Sequelize.DATE, allowNull: false },
    });
    // One bookmark per user per trip; also serves "my bookmarks" lookups.
    await queryInterface.addIndex("trip_bookmarks", ["user_id", "trip_id"], {
      unique: true,
      name: "trip_bookmarks_user_id_trip_id_key",
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable("trip_bookmarks");
  },
};
