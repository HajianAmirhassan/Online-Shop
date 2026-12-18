using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Shop.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class CategoryCover : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "CoverMediaId",
                table: "Categories",
                type: "int",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_Categories_CoverMediaId",
                table: "Categories",
                column: "CoverMediaId");

            migrationBuilder.AddForeignKey(
                name: "FK_Categories_SiteMedia_CoverMediaId",
                table: "Categories",
                column: "CoverMediaId",
                principalTable: "SiteMedia",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_Categories_SiteMedia_CoverMediaId",
                table: "Categories");

            migrationBuilder.DropIndex(
                name: "IX_Categories_CoverMediaId",
                table: "Categories");

            migrationBuilder.DropColumn(
                name: "CoverMediaId",
                table: "Categories");
        }
    }
}
