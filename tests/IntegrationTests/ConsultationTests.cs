using System.Net;
using System.Net.Http.Json;

namespace Shop.IntegrationTests;

public sealed class ConsultationTests(ApiFixture fixture) : StoreTestBase(fixture)
{
    private sealed record ConsultationBody(int Id, string Mobile, string Details, string Status, byte[] RowVersion);
    private sealed record ConsultationPage(ConsultationBody[] Items, int Total);
    private sealed record ConsultationDashboard(int NewConsultations);

    [Fact]
    public async Task StoreRequest_IsPrivateAndCanBeFollowedUpBySalesStaff()
    {
        var shopper = NewShopper();
        var details = $"مشاوره خرید {Guid.NewGuid():N}";
        var body = new { fullName = "علی رضایی", mobile = "۰۹۱۲۷۶۵۴۳۲۱", details };
        Assert.Equal(HttpStatusCode.OK, (await shopper.SendAsync(HttpMethod.Post, "/api/v1/store/consultations", body)).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await shopper.SendAsync(HttpMethod.Post, "/api/v1/store/consultations", new { body.fullName, mobile = "abc", details })).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await NewClient().GetAsync("/api/v1/admin/consultations")).StatusCode);
        var direct = await NewClient().PostAsJsonAsync("/api/v1/store/consultations", body);
        Assert.True(direct.StatusCode is HttpStatusCode.Unauthorized or HttpStatusCode.Forbidden or HttpStatusCode.NotFound);

        var admin = await LoginAdminAsync();
        var list = await GetOkAsync<ConsultationPage>(admin, "/api/v1/admin/consultations?status=new");
        Assert.Equal(list.Total, (await GetOkAsync<ConsultationDashboard>(admin, "/api/v1/admin/dashboard")).NewConsultations);
        var request = Assert.Single(list.Items, item => item.Details == details);
        Assert.Equal("09127654321", request.Mobile);
        var url = $"/api/v1/admin/consultations/{request.Id}";
        await SendOkAsync<bool>(admin, HttpMethod.Put, url, new { status = "contacted", request.RowVersion });
        Assert.Equal(HttpStatusCode.Conflict, (await SendAsync(admin, HttpMethod.Put, url, new { status = "closed", request.RowVersion })).StatusCode);
        var contacted = await GetOkAsync<ConsultationPage>(admin, "/api/v1/admin/consultations?status=contacted");
        Assert.Contains(contacted.Items, item => item.Id == request.Id && item.Status == "contacted");
    }
}
