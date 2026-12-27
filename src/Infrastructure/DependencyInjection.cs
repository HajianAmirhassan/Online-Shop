using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Shop.Application.Accounts;
using Shop.Application.Admin;
using Shop.Application.Catalog;
using Shop.Application.Blog;
using Shop.Application.Content;
using Shop.Application.Discounts;
using Shop.Infrastructure.Blog;
using Shop.Infrastructure.Content;
using Shop.Infrastructure.Discounts;
using Shop.Application.Orders;
using Shop.Application.Payments;
using Shop.Application.Settings;
using Shop.Application.Site;
using Shop.Infrastructure.Site;
using Shop.Infrastructure.Settings;
using Shop.Infrastructure.Orders;
using Shop.Infrastructure.Accounts;
using Shop.Infrastructure.Catalog;
using Shop.Infrastructure.Identity;
using Shop.Infrastructure.Payments;
using Shop.Infrastructure.Persistence;

namespace Shop.Infrastructure;

public static class DependencyInjection
{
    public static IServiceCollection AddInfrastructure(
        this IServiceCollection services,
        IConfiguration configuration,
        IHostEnvironment environment)
    {
        var connectionString = configuration.GetConnectionString("Default");
        if (string.IsNullOrWhiteSpace(connectionString))
        {
            throw new InvalidOperationException(
                "ConnectionStrings:Default is not configured. Set the ConnectionStrings__Default environment variable or user-secrets.");
        }

        services.AddSingleton<Shop.Infrastructure.Site.LinkStateInterceptor>();
        services.AddSingleton<Shop.Application.Search.ICatalogSearch, Shop.Infrastructure.Search.CatalogSearchIndex>();
        services.AddSingleton<Shop.Infrastructure.Search.CatalogSearchInterceptor>();
        services.AddDbContext<ShopDbContext>((sp, options) => options
            .UseSqlServer(connectionString)
            .AddInterceptors(sp.GetRequiredService<Shop.Infrastructure.Site.LinkStateInterceptor>(), sp.GetRequiredService<Shop.Infrastructure.Search.CatalogSearchInterceptor>()));

        services.AddIdentityCore<ApplicationUser>(options =>
            {
                options.User.RequireUniqueEmail = false; // admins sign in by username and may have no e-mail; customers' username IS their e-mail (unique)
                options.Password.RequiredLength = PasswordRules.MinLength;
                options.Password.RequireDigit = false;
                options.Password.RequireLowercase = false;
                options.Password.RequireUppercase = false;
                options.Password.RequireNonAlphanumeric = false;
                options.Lockout.MaxFailedAccessAttempts = 5;
                options.Lockout.DefaultLockoutTimeSpan = TimeSpan.FromMinutes(15);
                options.Lockout.AllowedForNewUsers = true;
            })
            .AddRoles<ApplicationRole>()
            .AddErrorDescriber<PersianIdentityErrorDescriber>()
            .AddEntityFrameworkStores<ShopDbContext>()
            .AddSignInManager();

        // Overrides Identity's own (Try-registered) default: the sign-in ticket never carries permission claims.
        services.AddScoped<IUserClaimsPrincipalFactory<ApplicationUser>, MinimalClaimsPrincipalFactory>();
        services.AddMemoryCache();
        services.AddScoped<IPermissionCache, PermissionCache>();
        services.AddScoped<IClaimsTransformation, LivePermissionsClaimsTransformation>();

        services.AddSingleton(TimeProvider.System);
        services.AddSingleton<LoginThrottle>();
        services.AddScoped<IAccountService, AccountService>();
        services.AddScoped<ICatalogService, CatalogService>();
        services.AddScoped<ICatalogAdminService, CatalogAdminService>();
        services.AddScoped<IStockService, StockService>();
        services.AddScoped<IStockAdminService, StockAdminService>();
        services.AddScoped<IContentService, ContentService>();
        services.AddScoped<IAdminContentService, AdminContentService>();
        services.AddScoped<IBlogService, BlogService>();
        services.AddScoped<IAdminBlogService, AdminBlogService>();
        services.AddScoped<IAdminDiscountService, AdminDiscountService>();
        services.AddScoped<IDashboardService, DashboardService>();
        services.AddScoped<IReportsService, Shop.Infrastructure.Orders.ReportsService>();
        services.AddScoped<IShopActivityService, ShopActivityService>();
        services.AddScoped<IConsultationService, ConsultationService>();
        services.Configure<CheckoutOptions>(configuration.GetSection(CheckoutOptions.SectionName));
        services.Configure<StoreDefaultsOptions>(configuration.GetSection(StoreDefaultsOptions.SectionName));
        services.AddSingleton<StoreSettingsProvider>();
        services.AddSingleton<IStoreSettings>(sp => sp.GetRequiredService<StoreSettingsProvider>());
        services.AddScoped<IStoreInfoService, StoreInfoService>();
        services.AddScoped<IAdminSettingsService, AdminSettingsService>();
        services.AddScoped<Shop.Application.Staff.IStaffService, Shop.Infrastructure.Staff.StaffService>();
        services.AddScoped<Shop.Application.Catalog.Transfer.ICatalogTransferService, Shop.Infrastructure.Catalog.CatalogTransferService>();
        services.AddScoped<Shop.Application.Reviews.IReviewService, Shop.Infrastructure.Reviews.ReviewService>();
        services.AddScoped<Shop.Application.Reviews.IAdminReviewService, Shop.Infrastructure.Reviews.AdminReviewService>();
        services.AddScoped<Shop.Infrastructure.Seo.SeoService>();
        services.AddScoped<Shop.Application.Seo.IAdminSeoService>(sp => sp.GetRequiredService<Shop.Infrastructure.Seo.SeoService>());
        services.AddScoped<Shop.Application.Seo.IPublicSeoService>(sp => sp.GetRequiredService<Shop.Infrastructure.Seo.SeoService>());
        services.AddScoped<ICartService, CartService>();
        services.AddScoped<IOrderService, OrderService>();
        services.AddScoped<IAdminOrderService, AdminOrderService>();
        services.AddScoped<SiteCompiler>();
        services.AddSingleton<ISiteConfigService, SiteConfigProvider>();
        services.AddScoped<IAdminSiteService, AdminSiteService>();
        services.AddScoped<ISiteLinkTargets, SiteLinkTargets>();
        services.Configure<MediaOptions>(configuration.GetSection(MediaOptions.SectionName));
        services.AddSingleton<IMediaStorage, LocalMediaStorage>();

        services.Configure<DatabaseOptions>(configuration.GetSection(DatabaseOptions.SectionName));
        services.Configure<SeedOptions>(configuration.GetSection(SeedOptions.SectionName));
        services.AddScoped<CatalogSeeder>();
        services.AddScoped<SiteSeeder>();
        services.AddScoped<SiteLinkConverter>();
        services.AddScoped<Shop.Infrastructure.Translations.TranslationSeeder>();
        services.AddSingleton<Shop.Infrastructure.Translations.TranslationCache>();
        services.AddScoped<Shop.Application.Translations.IAdminTranslationService, Shop.Infrastructure.Translations.AdminTranslationService>();
        services.AddHostedService<Shop.Infrastructure.Translations.TranslationRefreshService>();
        services.AddSingleton<Shop.Infrastructure.Routing.RouteTable>();
        services.AddSingleton<Shop.Application.Routing.IRouteTable>(sp => sp.GetRequiredService<Shop.Infrastructure.Routing.RouteTable>());
        services.AddScoped<Shop.Application.Routing.IRouteService, Shop.Infrastructure.Routing.RouteService>();
        services.AddScoped<Shop.Infrastructure.Routing.RouteSeeder>();
        services.AddHostedService<Shop.Infrastructure.Routing.RouteRefreshService>();
        services.AddScoped<DatabaseInitializer>();

        if (environment.IsDevelopment() || environment.IsEnvironment("Testing"))
        {
            services.AddSingleton<FakePaymentGateway>();
            services.AddSingleton<IPaymentGateway>(sp => sp.GetRequiredService<FakePaymentGateway>());
        }

        return services;
    }
}
