using Shop.Domain.Common;
using Shop.Domain.Orders;

namespace Shop.Domain.Settings;

/// <summary>One optional city-specific tariff. The fallback is the store's flat fee.</summary>
public sealed record ShippingRule(string Province, string City, long Fee, string Estimate)
{
    public static IReadOnlyList<ShippingRule> Parse(string? input) => TryParse(input, out var rules) ? rules : [];

    public static bool TryParse(string? input, out IReadOnlyList<ShippingRule> rules)
    {
        var parsed = new List<ShippingRule>();
        rules = parsed;
        var lines = (input ?? string.Empty).Split('\n', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries);
        if (lines.Length > 300) return false;
        var seen = new HashSet<(string Province, string City)>();
        foreach (var line in lines)
        {
            var fields = line.Split('|', StringSplitOptions.TrimEntries);
            if (fields.Length != 4) return false;
            var province = PersianText.Normalize(fields[0]);
            var city = PersianText.Normalize(fields[1]);
            var estimate = PersianText.Normalize(fields[3]);
            if (province.Length is < 1 or > 100 || city.Length is < 1 or > 100 || estimate.Length > 120 ||
                !long.TryParse(Digits.ToLatin(fields[2]), out var fee) || fee is < 0 or > StoreSettingsRules.MaxAmount ||
                !seen.Add((PersianText.SearchKey(province), PersianText.SearchKey(city)))) return false;
            parsed.Add(new ShippingRule(province, city, fee, estimate));
        }
        return true;
    }
}
