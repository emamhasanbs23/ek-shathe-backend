"use strict";

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable("users", {
      id: {
        type: Sequelize.INTEGER,
        primaryKey: true,
        autoIncrement: true,
        allowNull: false,
      },
      name: { type: Sequelize.STRING(100), allowNull: false },
      email: { type: Sequelize.STRING(255), allowNull: false, unique: true },
      passwordHash: { type: Sequelize.STRING, allowNull: false },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
    });

    await queryInterface.createTable("refresh_tokens", {
      id: {
        type: Sequelize.INTEGER,
        primaryKey: true,
        autoIncrement: true,
        allowNull: false,
      },
      userId: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: "users", key: "id" },
        onDelete: "CASCADE",
      },
      tokenHash: { type: Sequelize.STRING, allowNull: false, unique: true },
      expiresAt: { type: Sequelize.DATE, allowNull: false },
      revokedAt: { type: Sequelize.DATE, allowNull: true },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
    });

    await queryInterface.createTable("trips", {
      id: {
        type: Sequelize.INTEGER,
        primaryKey: true,
        autoIncrement: true,
        allowNull: false,
      },
      title: { type: Sequelize.STRING(150), allowNull: true },
      description: { type: Sequelize.TEXT, allowNull: true },
      origin: { type: Sequelize.STRING(150), allowNull: true },
      destination: { type: Sequelize.STRING(150), allowNull: false },
      organizer_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: "users", key: "id" },
      },
      start_date: { type: Sequelize.DATE, allowNull: false },
      end_date: { type: Sequelize.DATE, allowNull: false },
      capacity: { type: Sequelize.INTEGER, allowNull: false },
      status: {
        type: Sequelize.STRING(30),
        allowNull: false,
        defaultValue: "OPEN",
      },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
    });

    await queryInterface.createTable("trip_members", {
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
      user_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: "users", key: "id" },
        onDelete: "CASCADE",
      },
      role: { type: Sequelize.STRING(30), allowNull: false },
      status: {
        type: Sequelize.STRING(30),
        allowNull: false,
        defaultValue: "ACTIVE",
      },
      joined_at: { type: Sequelize.DATE, allowNull: false },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
    });
    await queryInterface.addConstraint("trip_members", {
      fields: ["trip_id", "user_id"],
      type: "unique",
      name: "trip_members_trip_user_unique",
    });

    await queryInterface.createTable("join_requests", {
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
      user_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: "users", key: "id" },
        onDelete: "CASCADE",
      },
      message: { type: Sequelize.TEXT, allowNull: true },
      status: {
        type: Sequelize.STRING(30),
        allowNull: false,
        defaultValue: "PENDING",
      },
      decided_at: { type: Sequelize.DATE, allowNull: true },
      decided_by: { type: Sequelize.INTEGER, allowNull: true },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
    });

    await queryInterface.createTable("expenses", {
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
      created_by: { type: Sequelize.INTEGER, allowNull: false },
      paid_by: { type: Sequelize.INTEGER, allowNull: false },
      title: { type: Sequelize.STRING(200), allowNull: false },
      amount: { type: Sequelize.BIGINT, allowNull: false },
      type: { type: Sequelize.STRING(30), allowNull: false },
      category: { type: Sequelize.STRING(80), allowNull: true },
      status: {
        type: Sequelize.STRING(30),
        allowNull: false,
        defaultValue: "ACTIVE",
      },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
    });

    await queryInterface.createTable("expense_participants", {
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
      user_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: "users", key: "id" },
      },
      share_amount: { type: Sequelize.BIGINT, allowNull: false },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
    });
    await queryInterface.addConstraint("expense_participants", {
      fields: ["expense_id", "user_id"],
      type: "unique",
      name: "expense_participants_expense_user_unique",
    });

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

    await queryInterface.createTable("settlement_snapshots", {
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
      generated_by: { type: Sequelize.INTEGER, allowNull: false },
      status: {
        type: Sequelize.STRING(30),
        allowNull: false,
        defaultValue: "ACTIVE",
      },
      balances_json: { type: Sequelize.TEXT, allowNull: false },
      generated_at: { type: Sequelize.DATE, allowNull: false },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
    });

    await queryInterface.createTable("settlements", {
      id: {
        type: Sequelize.INTEGER,
        primaryKey: true,
        autoIncrement: true,
        allowNull: false,
      },
      snapshot_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: "settlement_snapshots", key: "id" },
        onDelete: "CASCADE",
      },
      trip_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: "trips", key: "id" },
      },
      from_user_id: { type: Sequelize.INTEGER, allowNull: false },
      to_user_id: { type: Sequelize.INTEGER, allowNull: false },
      amount: { type: Sequelize.BIGINT, allowNull: false },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
    });

    await queryInterface.createTable("settlement_payments", {
      id: {
        type: Sequelize.INTEGER,
        primaryKey: true,
        autoIncrement: true,
        allowNull: false,
      },
      settlement_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        unique: true,
        references: { model: "settlements", key: "id" },
        onDelete: "CASCADE",
      },
      amount: { type: Sequelize.BIGINT, allowNull: false },
      status: {
        type: Sequelize.STRING(30),
        allowNull: false,
        defaultValue: "PENDING",
      },
      marked_paid_at: { type: Sequelize.DATE, allowNull: true },
      confirmed_at: { type: Sequelize.DATE, allowNull: true },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
    });

    await queryInterface.createTable("notifications", {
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
      },
      type: { type: Sequelize.STRING(50), allowNull: false },
      title: { type: Sequelize.STRING(200), allowNull: false },
      body: { type: Sequelize.STRING(500), allowNull: false },
      read_at: { type: Sequelize.DATE, allowNull: true },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
    });
    // IF NOT EXISTS keeps re-runs safe if Postgres already created matching indexes.
    await queryInterface.sequelize.query(
      'CREATE INDEX IF NOT EXISTS "notifications_user_id_created_at" ON "notifications" ("user_id", "createdAt");'
    );
    await queryInterface.sequelize.query(
      'CREATE INDEX IF NOT EXISTS "notifications_user_id_read_at" ON "notifications" ("user_id", "read_at");'
    );
  },

  async down(queryInterface) {
    await queryInterface.dropTable("notifications");
    await queryInterface.dropTable("settlement_payments");
    await queryInterface.dropTable("settlements");
    await queryInterface.dropTable("settlement_snapshots");
    await queryInterface.dropTable("expense_adjustments");
    await queryInterface.dropTable("expense_participants");
    await queryInterface.dropTable("expenses");
    await queryInterface.dropTable("join_requests");
    await queryInterface.dropTable("trip_members");
    await queryInterface.dropTable("trips");
    await queryInterface.dropTable("refresh_tokens");
    await queryInterface.dropTable("users");
  },
};
