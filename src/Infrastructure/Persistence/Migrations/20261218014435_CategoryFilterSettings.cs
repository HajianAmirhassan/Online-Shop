using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Shop.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class CategoryFilterSettings : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "FilterCodes",
                table: "Categories",
                type: "varchar(1024)",
                unicode: false,
                maxLength: 1024,
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "CoverMediaId",
                table: "BlogPosts",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "IsCollection",
                table: "BlogPosts",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<string>(
                name: "RelatedCategoryIds",
                table: "BlogPosts",
                type: "nvarchar(max)",
                nullable: false,
                defaultValue: "[]");

            migrationBuilder.AddColumn<string>(
                name: "RelatedProductIds",
                table: "BlogPosts",
                type: "nvarchar(max)",
                nullable: false,
                defaultValue: "[]");

            migrationBuilder.CreateIndex(
                name: "IX_BlogPosts_CoverMediaId",
                table: "BlogPosts",
                column: "CoverMediaId");

            migrationBuilder.AddForeignKey(
                name: "FK_BlogPosts_SiteMedia_CoverMediaId",
                table: "BlogPosts",
                column: "CoverMediaId",
                principalTable: "SiteMedia",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_BlogPosts_SiteMedia_CoverMediaId",
                table: "BlogPosts");

            migrationBuilder.DropIndex(
                name: "IX_BlogPosts_CoverMediaId",
                table: "BlogPosts");

            migrationBuilder.DropColumn(
                name: "FilterCodes",
                table: "Categories");

            migrationBuilder.DropColumn(
                name: "CoverMediaId",
                table: "BlogPosts");

            migrationBuilder.DropColumn(
                name: "IsCollection",
                table: "BlogPosts");

            migrationBuilder.DropColumn(
                name: "RelatedCategoryIds",
                table: "BlogPosts");

            migrationBuilder.DropColumn(
                name: "RelatedProductIds",
                table: "BlogPosts");
        }
    }
}
