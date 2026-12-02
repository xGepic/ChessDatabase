using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ChessDatabase.Api.Collection.Migrations;

/// <inheritdoc />
public partial class _20261202213127_RemoveRepertoireAndTraining : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropTable(
            name: "RepertoireNodes");

        migrationBuilder.DropTable(
            name: "TrainingItems");
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.CreateTable(
            name: "RepertoireNodes",
            columns: table => new
            {
                Id = table.Column<int>(type: "INTEGER", nullable: false)
                    .Annotation("Sqlite:Autoincrement", true),
                ParentId = table.Column<int>(type: "INTEGER", nullable: true),
                Comment = table.Column<string>(type: "TEXT", maxLength: 10000, nullable: true),
                Order = table.Column<int>(type: "INTEGER", nullable: false),
                San = table.Column<string>(type: "TEXT", maxLength: 10, nullable: false),
                Side = table.Column<string>(type: "TEXT", maxLength: 5, nullable: false),
                Uci = table.Column<string>(type: "TEXT", maxLength: 5, nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_RepertoireNodes", x => x.Id);
                table.ForeignKey(
                    name: "FK_RepertoireNodes_RepertoireNodes_ParentId",
                    column: x => x.ParentId,
                    principalTable: "RepertoireNodes",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateTable(
            name: "TrainingItems",
            columns: table => new
            {
                Id = table.Column<int>(type: "INTEGER", nullable: false)
                    .Annotation("Sqlite:Autoincrement", true),
                DueAt = table.Column<DateTime>(type: "TEXT", nullable: false),
                Ease = table.Column<double>(type: "REAL", nullable: false),
                IntervalDays = table.Column<int>(type: "INTEGER", nullable: false),
                Key = table.Column<string>(type: "TEXT", maxLength: 100, nullable: false),
                Kind = table.Column<string>(type: "TEXT", maxLength: 20, nullable: false),
                Repetitions = table.Column<int>(type: "INTEGER", nullable: false),
                ReviewedAt = table.Column<DateTime>(type: "TEXT", nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_TrainingItems", x => x.Id);
            });

        migrationBuilder.CreateIndex(
            name: "IX_RepertoireNodes_ParentId",
            table: "RepertoireNodes",
            column: "ParentId");

        migrationBuilder.CreateIndex(
            name: "IX_RepertoireNodes_Side_ParentId_Order",
            table: "RepertoireNodes",
            columns: new[] { "Side", "ParentId", "Order" });

        migrationBuilder.CreateIndex(
            name: "IX_TrainingItems_Kind_DueAt",
            table: "TrainingItems",
            columns: new[] { "Kind", "DueAt" });

        migrationBuilder.CreateIndex(
            name: "IX_TrainingItems_Kind_Key",
            table: "TrainingItems",
            columns: new[] { "Kind", "Key" },
            unique: true);
    }
}
