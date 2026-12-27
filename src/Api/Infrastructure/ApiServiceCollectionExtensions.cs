using System.Diagnostics;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Threading.RateLimiting;
using FluentValidation;
using Microsoft.AspNetCore.Authorization;
using System.Net;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.Options;
using Shop.Application.Orders;
using Shop.Application.Accounts;
using Shop.Application.Common;
using Shop.Domain.Security;
using Shop.Infrastructure.Persistence;

namespace Shop.Api.Infrastructure;

/// <summary>Settings that must be real before a production start.</summary>
public static class StartupChecks
{
    /// <summary>
    /// Throws when AllowedHosts is "*"/empty, a seeded admin password is set, or the storefront key is missing or a placeholder. Card details are not checked here: checkout simply does not
    /// offer card-to-card until the store settings hold a valid card.
    /// </summary>
    public static void RequireProductionSettings(IConfiguration configuration)
    {
        if (!string.IsNullOrEmpty(configuration["Seed:AdminPassword"]))
        {
            throw new InvalidOperationException(
                "Seed:AdminPassword must not be set in Production. Create the first admin with `dotnet Shop.Api.dll create-admin --email <e-mail>`.");
        }

        // The Host header is only accepted for the real domain(s): "*" (any host) is not allowed in production.
        var hosts = (configuration["AllowedHosts"] ?? string.Empty).Split(';', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
        if (hosts.Length == 0 || hosts.Contains("*"))
        {
            throw new InvalidOperationException(
                "AllowedHosts must list the real host name(s), for example AllowedHosts=shop.example.ir (a bare * is not allowed in Production).");
        }

        if (!StorefrontKeyRules.IsAcceptableForProduction(configuration[$"{StorefrontOptions.SectionName}:{nameof(StorefrontOptions.ApiKey)}"]))
        {
            throw new InvalidOperationException(
                $"Storefront:ApiKey must be set to a random secret of at least {StorefrontKeyRules.MinLength} characters (not a placeholder).");
        }

    }
}

internal static class StoreEndpointsPolicies
{
    public const string Cart = "store-cart";
    public const string Order = "store-order";
    public const string Lookup = "store-lookup";
    public const string Review = "store-review";
    public const string ProductView = "store-product-view";
    public const string Activity = "store-activity";
    public const string Consultation = "store-consultation";
    public const string Discount = "store-discount";
    public const string CartTokenHeader = "X-Cart-Token";
    public const string IdempotencyKeyHeader = "Idempotency-Key";
}

public static class ApiServiceCollectionExtensions
{
    public const string AuthRateLimitPolicy = "auth";
    public const string CustomerPolicy = "Customer";

    public static IServiceCollection AddApiServices(
        this IServiceCollection services,
        IConfiguration configuration,
        IWebHostEnvironment environment)
    {
        if (environment.IsProduction())
        {
            StartupChecks.RequireProductionSettings(configuration);
        }


        services.AddHttpContextAccessor();
        services.Configure<StorefrontOptions>(configuration.GetSection(StorefrontOptions.SectionName));
        services.Configure<ForwardedHeadersOptions>(options =>
        {
            // Only X-Forwarded-For, one hop, and only from the configured storefront address(es); from anyone else the
            // header is ignored, so a browser-supplied value can never choose its own rate-limit key.
            options.ForwardedHeaders = ForwardedHeaders.XForwardedFor;
            options.ForwardLimit = 1;
            var trusted = configuration.GetSection($"{StorefrontOptions.SectionName}:{nameof(StorefrontOptions.TrustedProxies)}").Get<string[]>() ?? [];
            if (trusted.Length > 0)
            {
                options.KnownProxies.Clear();
                options.KnownIPNetworks.Clear();
                foreach (var entry in trusted)
                {
                    if (entry.Contains('/'))
                    {
                        options.KnownIPNetworks.Add(System.Net.IPNetwork.Parse(entry));
                    }
                    else
                    {
                        options.KnownProxies.Add(IPAddress.Parse(entry));
                    }
                }
            }
        });
        services.AddScoped<ICurrentUser, HttpContextCurrentUser>();

        services.AddValidatorsFromAssemblyContaining<RegisterCustomerRequestValidator>();
        ValidationText.Configure(); // built-in validator messages and property names as translation keys

        // Enums travel as camelCase strings ("published"), never as numbers.
        services.ConfigureHttpJsonOptions(options =>
            options.SerializerOptions.Converters.Add(new JsonStringEnumConverter(JsonNamingPolicy.CamelCase)));

        services.AddProblemDetails(options =>
            options.CustomizeProblemDetails = context =>
                context.ProblemDetails.Extensions["traceId"] = Activity.Current?.Id ?? context.HttpContext.TraceIdentifier);
        services.AddExceptionHandler<GlobalExceptionHandler>();

        // Controllers keep every behavior the minimal-API endpoints had: the same JSON options, a bare 400 for a request that
        // cannot be bound (the status-code pages give it its Persian title), no MVC English problem bodies, and the
        // same CSRF / key / validation rules as filters (see Controllers/ControllerFilters.cs).
        services.AddControllers(options =>
            {
                options.SuppressImplicitRequiredAttributeForNonNullableReferenceTypes = true; // FluentValidation owns "required"
                options.AllowEmptyInputInBodyModelBinding = true; // an empty body reaches the action as null, like before
                options.Filters.Add<Controllers.CsrfFilter>(Controllers.FilterOrder.Csrf); // the wrapper, not the filter, carries the order
                options.Filters.Add<Controllers.RequiredBodyFilter>(Controllers.FilterOrder.RequiredBody);
            })
            .AddJsonOptions(options => options.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter(JsonNamingPolicy.CamelCase)))
            .ConfigureApiBehaviorOptions(options =>
            {
                options.SuppressMapClientErrors = true;
                options.InvalidModelStateResponseFactory = _ => new Microsoft.AspNetCore.Mvc.StatusCodeResult(StatusCodes.Status400BadRequest);
            });

        services.AddOpenApi(options =>
        {
            options.AddOperationTransformer((operation, context, _) =>
            {
                // The document has always described JSON bodies as required and as application/json only; MVC adds
                // application/*+json and text/json and drops "required" because empty bodies are let through to the validators.
                if (context.Description.ActionDescriptor is Microsoft.AspNetCore.Mvc.Controllers.ControllerActionDescriptor
                    && operation.RequestBody is Microsoft.OpenApi.OpenApiRequestBody { Content: { } content } body
                    && content.ContainsKey("application/json"))
                {
                    foreach (var mediaType in content.Keys.Where(key => key != "application/json").ToList())
                    {
                        content.Remove(mediaType);
                    }

                    body.Required = true;
                }

                return Task.CompletedTask;
            });

            // Every /api/v1 response is wrapped in ResponseModel<T> by ResponseEnvelopeMiddleware; this transformer
            // makes the OpenAPI document reflect what clients actually receive.
            options.AddDocumentTransformer<ResponseEnvelopeOpenApiTransformer>();
        });
        services.AddHealthChecks().AddDbContextCheck<ShopDbContext>("database", tags: ["ready"]);

        services.AddAuthentication(IdentityConstants.ApplicationScheme).AddIdentityCookies();
        var requireSecureCookie = configuration.GetValue("Auth:RequireSecureCookie", true);
        services.ConfigureApplicationCookie(options =>
        {
            options.Cookie.Name = "shop_auth";
            options.Cookie.HttpOnly = true;
            options.Cookie.SameSite = SameSiteMode.Lax;
            options.Cookie.SecurePolicy = requireSecureCookie ? CookieSecurePolicy.Always : CookieSecurePolicy.SameAsRequest;
            options.ExpireTimeSpan = TimeSpan.FromHours(configuration.GetValue("Auth:SessionHours", 8));
            options.SlidingExpiration = true;

            // This is an API: answer 401/403 instead of redirecting to a login page.
            options.Events.OnRedirectToLogin = context =>
            {
                context.Response.StatusCode = StatusCodes.Status401Unauthorized;
                return Task.CompletedTask;
            };
            options.Events.OnRedirectToAccessDenied = context =>
            {
                context.Response.StatusCode = StatusCodes.Status403Forbidden;
                return Task.CompletedTask;
            };
        });

        // Check the security stamp on every request: logging out or changing the password kills every other session at once.
        services.Configure<SecurityStampValidatorOptions>(options => options.ValidationInterval = TimeSpan.Zero);

        services.AddAuthorizationBuilder()
            .AddPolicy(CustomerPolicy, policy => policy.RequireRole(Roles.Customer))
            .AddPermissionPolicies();

        services.AddAntiforgery(options =>
        {
            options.HeaderName = "X-XSRF-TOKEN";
            options.Cookie.Name = "shop_csrf";
            options.Cookie.HttpOnly = true;
            options.Cookie.SameSite = SameSiteMode.Lax;
            options.Cookie.SecurePolicy = requireSecureCookie ? CookieSecurePolicy.Always : CookieSecurePolicy.SameAsRequest;
        });

        var permitLimit = configuration.GetValue("RateLimiting:AuthPermitLimit", 10);
        var windowSeconds = configuration.GetValue("RateLimiting:WindowSeconds", 60);
        services.AddRateLimiter(options =>
        {
            options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
            options.AddPolicy(AuthRateLimitPolicy, httpContext =>
                RateLimitPartition.GetFixedWindowLimiter(
                    httpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown",
                    _ => new FixedWindowRateLimiterOptions
                    {
                        PermitLimit = permitLimit,
                        Window = TimeSpan.FromSeconds(windowSeconds),
                        QueueLimit = 0,
                    }));

            // Store limits are per client IP (the real one, via the trusted storefront); read lazily from options.
            options.AddPolicy(StoreEndpointsPolicies.Cart, http => ForIp(http, 120, TimeSpan.FromMinutes(1)));
            options.AddPolicy(StoreEndpointsPolicies.Lookup, http => ForIp(http, 30, TimeSpan.FromMinutes(1)));
            options.AddPolicy(StoreEndpointsPolicies.ProductView, http => ForIp(http, 120, TimeSpan.FromMinutes(1)));
            options.AddPolicy(StoreEndpointsPolicies.Activity, http => ForIp(http, 180, TimeSpan.FromMinutes(1)));
            options.AddPolicy(StoreEndpointsPolicies.Consultation, http => ForIp(http, 5, TimeSpan.FromMinutes(10)));
            // A review takes a minute to write: a handful per address per ten minutes is generous for a person and a wall for a script.
            options.AddPolicy(StoreEndpointsPolicies.Review, http => ForIp(http, 5, TimeSpan.FromMinutes(10)));
            // A handful of guesses per address per ten minutes: enough for a typo, a wall for brute-forcing codes.
            options.AddPolicy(StoreEndpointsPolicies.Discount, http => ForIp(http, 10, TimeSpan.FromMinutes(10)));
            options.AddPolicy(StoreEndpointsPolicies.Order, http =>
            {
                var checkout = http.RequestServices.GetRequiredService<IOptions<CheckoutOptions>>().Value;
                return ForIp(http, checkout.OrderPermitLimit, TimeSpan.FromMinutes(checkout.OrderWindowMinutes));
            });
        });

        var origins = configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? [];
        services.AddCors(options =>
        {
            if (origins.Length > 0)
            {
                options.AddDefaultPolicy(policy => policy
                    .WithOrigins(origins)
                    .WithHeaders("Content-Type", "X-XSRF-TOKEN")
                    .WithMethods("GET", "POST", "PUT", "PATCH", "DELETE")
                    .AllowCredentials());
            }
        });

        return services;
    }

    private static RateLimitPartition<string> ForIp(HttpContext http, int permits, TimeSpan window) =>
        RateLimitPartition.GetFixedWindowLimiter(
            $"{http.GetEndpoint()?.DisplayName}|{ClientIp.From(http)}",
            _ => new FixedWindowRateLimiterOptions { PermitLimit = permits, Window = window, QueueLimit = 0 });

    /// <summary>One policy per permission, named exactly like the permission ("Settings.Manage").</summary>
    private static AuthorizationBuilder AddPermissionPolicies(this AuthorizationBuilder builder)
    {
        foreach (var permission in Permissions.All)
        {
            builder.AddPolicy(permission, policy => policy.RequireClaim(Permissions.ClaimType, permission));
        }

        return builder;
    }
}
