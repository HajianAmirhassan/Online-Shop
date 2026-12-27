using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;
using Shop.Domain.Blog;
using Shop.Domain.Catalog;
using Shop.Domain.Content;
using Shop.Domain.Customers;
using Shop.Domain.Discounts;
using Shop.Domain.Inventory;
using Shop.Domain.Orders;
using Shop.Domain.Settings;
using Shop.Domain.Site;
using Shop.Domain.Routing;
using Shop.Domain.Reviews;
using Shop.Domain.Security;
using Shop.Domain.Seo;
using Shop.Domain.Translations;
using Shop.Infrastructure.Identity;

namespace Shop.Infrastructure.Persistence;

public sealed class ShopDbContext(DbContextOptions<ShopDbContext> options)
    : IdentityDbContext<ApplicationUser, ApplicationRole, Guid>(options)
{
    public DbSet<Customer> Customers => Set<Customer>();
    public DbSet<ConsultationRequest> ConsultationRequests => Set<ConsultationRequest>();
    public DbSet<Category> Categories => Set<Category>();
    public DbSet<Brand> Brands => Set<Brand>();
    public DbSet<Product> Products => Set<Product>();
    public DbSet<ShopActivity> ShopActivities => Set<ShopActivity>();
    public DbSet<ProductVariant> ProductVariants => Set<ProductVariant>();
    public DbSet<ProductImage> ProductImages => Set<ProductImage>();
    public DbSet<AttributeDefinition> Attributes => Set<AttributeDefinition>();
    public DbSet<AttributeOption> AttributeOptions => Set<AttributeOption>();
    public DbSet<ProductAttributeValue> ProductAttributeValues => Set<ProductAttributeValue>();
    public DbSet<Cart> Carts => Set<Cart>();
    public DbSet<CartItem> CartItems => Set<CartItem>();
    public DbSet<Order> Orders => Set<Order>();
    public DbSet<OrderItem> OrderItems => Set<OrderItem>();
    public DbSet<OrderStatusLog> OrderStatusLogs => Set<OrderStatusLog>();
    public DbSet<DiscountCode> DiscountCodes => Set<DiscountCode>();
    public DbSet<DiscountAuditLog> DiscountAuditLogs => Set<DiscountAuditLog>();
    public DbSet<StoreSetting> StoreSettings => Set<StoreSetting>();
    public DbSet<SettingsAuditLog> SettingsAuditLogs => Set<SettingsAuditLog>();
    public DbSet<StockAdjustment> StockAdjustments => Set<StockAdjustment>();
    public DbSet<ContentPage> ContentPages => Set<ContentPage>();
    public DbSet<ContentAuditLog> ContentAuditLogs => Set<ContentAuditLog>();
    public DbSet<BlogPost> BlogPosts => Set<BlogPost>();
    public DbSet<BlogAuditLog> BlogAuditLogs => Set<BlogAuditLog>();
    public DbSet<SiteConfigVersion> SiteConfigVersions => Set<SiteConfigVersion>();
    public DbSet<SiteMedia> SiteMedia => Set<SiteMedia>();
    public DbSet<SiteAuditLog> SiteAuditLogs => Set<SiteAuditLog>();
    public DbSet<Translation> Translations => Set<Translation>();
    public DbSet<TranslationAuditLog> TranslationAuditLogs => Set<TranslationAuditLog>();
    public DbSet<RouteEntry> RoutePaths => Set<RouteEntry>();
    public DbSet<RouteAuditLog> RouteAuditLogs => Set<RouteAuditLog>();
    public DbSet<StaffAuditLog> StaffAuditLogs => Set<StaffAuditLog>();
    public DbSet<CatalogTransferLog> CatalogTransferLogs => Set<CatalogTransferLog>();
    public DbSet<SeoMeta> SeoMetas => Set<SeoMeta>();
    public DbSet<ProductReview> ProductReviews => Set<ProductReview>();
    public DbSet<ReviewModerationLog> ReviewModerationLogs => Set<ReviewModerationLog>();
    public DbSet<FaqItem> FaqItems => Set<FaqItem>();

    protected override void OnModelCreating(ModelBuilder builder)
    {
        base.OnModelCreating(builder);

        builder.Entity<ApplicationUser>(user =>
        {
            user.ToTable("Users");
            user.Property(x => x.CreatedAtUtc).HasColumnType("datetime2");
            user.Property(x => x.DisplayName).HasMaxLength(128);
            user.Property(x => x.IsActive).HasDefaultValue(true);

            // Identity's default email index is non-unique; the UserName index already prevents
            // duplicates, this makes the email rule explicit and enforced by the database.
            user.HasIndex(x => x.NormalizedEmail)
                .HasDatabaseName("UX_Users_NormalizedEmail")
                .IsUnique()
                .HasFilter("[NormalizedEmail] IS NOT NULL");
        });

        builder.Entity<ApplicationRole>(role =>
        {
            role.ToTable("Roles");
            role.Property(x => x.Title).HasMaxLength(80);
        });
        builder.Entity<IdentityUserRole<Guid>>().ToTable("UserRoles");
        builder.Entity<IdentityUserClaim<Guid>>().ToTable("UserClaims");
        builder.Entity<IdentityUserLogin<Guid>>().ToTable("UserLogins");
        builder.Entity<IdentityRoleClaim<Guid>>().ToTable("RoleClaims");
        builder.Entity<IdentityUserToken<Guid>>().ToTable("UserTokens");

        builder.HasSequence<int>("OrderNumbers").StartsAt(1001).IncrementsBy(1);
        builder.Entity<ShopActivity>(activity =>
        {
            activity.Property(a => a.Kind).HasMaxLength(20).IsUnicode(false);
            activity.Property(a => a.SearchTerm).HasMaxLength(60);
            activity.HasIndex(a => a.AtUtc);
        });
        builder.Entity<ConsultationRequest>(request =>
        {
            request.Property(r => r.FullName).HasMaxLength(ConsultationRequest.NameMaxLength);
            request.Property(r => r.Mobile).HasMaxLength(11).IsUnicode(false);
            request.Property(r => r.Details).HasMaxLength(ConsultationRequest.DetailsMaxLength);
            request.Property(r => r.RowVersion).IsRowVersion();
            request.HasIndex(r => new { r.Status, r.CreatedAtUtc });
        });

        builder.ApplyConfigurationsFromAssembly(typeof(ShopDbContext).Assembly);
    }
}
