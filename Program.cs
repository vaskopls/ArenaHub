var builder = WebApplication.CreateBuilder(args);
var app = builder.Build();

// Serves wwwroot/index.html and the css/js files
app.UseDefaultFiles();
app.UseStaticFiles();

app.Run();
