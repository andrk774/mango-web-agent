// Mango's desktop only. Neither the Android key nor a browser panel session grants admin access.
app.Use(async (ctx, next) =>
{
    var path = ctx.Request.Path;
    bool mango = path.StartsWithSegments("/deck") || path.StartsWithSegments("/api/mango");
    if (mango)
    {
        if (ctx.Connection.LocalPort != Port || ctx.Connection.RemoteIpAddress is not { } ip || !IPAddress.IsLoopback(ip))
        {
            ctx.Response.StatusCode = StatusCodes.Status403Forbidden;
            return;
        }
        ctx.Response.Headers.CacheControl = "no-store";
        ctx.Response.Headers["X-Frame-Options"] = "DENY";
        ctx.Response.Headers["Referrer-Policy"] = "no-referrer";
        ctx.Response.Headers["Content-Security-Policy"] = "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'";
    }
    if (path.StartsWithSegments("/api/pair") || path.StartsWithSegments("/api/browsers"))
        ctx.Response.Headers.CacheControl = "no-store";
    await next(ctx);
});
foreach (var file in new[]{("deck","mango.html","text/html"),("deck/ui.js","deck.js","application/javascript"),("deck/mark.svg","mango.svg","image/svg+xml")})
    app.MapGet("/" + file.Item1, () => Results.Stream(AppPaths.Resource(file.Item2)!, file.Item3 + "; charset=utf-8"));

app.MapGet("/api/mango", (ConfigStore cfg) =>
{
    var (settings, version) = cfg.GetLive();
    return Results.Json(new {
        version = version.ToString(CultureInfo.InvariantCulture),
        machine = Environment.MachineName,
        external = settings.MangoExternal,
        runningExternal = mangoExternal,
        browser = settings.Lan.BrowserPanel,
        pages = settings.Pages.Where(p => p.Enabled && p.SubPage != true).Select(p => new {
            id = p.Id, title = p.Title,
            widgets = p.Widgets?.Select(w => new { type = w.Type, metric = w.Type=="stat" ? w.Str("metric") : null, x = w.X, y = w.Y, w = w.W, h = w.H }),
        })
    });
});
// Save only the switch the user chose. Keep credentials on the agent. Reject stale dashboards.
app.MapPost("/api/mango/{action}", IResult (string action, HttpRequest req, ConfigStore cfg) =>
{
    if (req.Headers["X-Mango-Deck"] != "1" || !req.Headers.TryGetValue("X-Config-Version", out var expected)) return Results.BadRequest();
    var (settings, version) = cfg.GetLive();
    if (version.ToString(CultureInfo.InvariantCulture) != expected.ToString()) return Results.Conflict();
    var clone = JsonSerializer.Deserialize<AgentConfig>(JsonSerializer.Serialize(settings, ConfigStore.WriteOpts),ConfigStore.ReadOpts)!;
    switch (action)
    {
        case "enable": clone.Lan.Enabled = true; break;
        case "disable": clone.Lan.Enabled = false; clone.Lan.BrowserPanel = false; break;
        case "browser-on": if (!clone.Lan.Enabled) return Results.BadRequest(); clone.Lan.BrowserPanel = true; break;
        case "browser-off": clone.Lan.BrowserPanel = false; break;
        case "external-on": clone.MangoExternal = true; break;
        case "external-off": clone.MangoExternal = false; break;
        case "rotate": clone.Lan.Token = ConfigStore.NewToken(); break;
        default: return Results.NotFound();
    }
    var error = cfg.Save(JsonSerializer.Serialize(clone,ConfigStore.WriteOpts),version,out _);
    if (error != null) return Results.Conflict();
    return Results.Ok();
});
