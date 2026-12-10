using MassTransit;
using NotificationService.Consumers;
using NotificationService.Services;

var builder = Host.CreateApplicationBuilder(args);

builder.Services.AddSingleton<IEmailSender, MailKitEmailSender>();

builder.Services.AddMassTransit(x =>
{
    x.AddConsumer<GoalSubmittedConsumer>();
    x.AddConsumer<GoalReviewedConsumer>();
    x.AddConsumer<GoalUnlockedConsumer>();

    x.UsingRabbitMq((context, cfg) =>
    {
        var host = builder.Configuration["RabbitMq:Host"] ?? "localhost";
        var user = builder.Configuration["RabbitMq:Username"] ?? "guest";
        var pass = builder.Configuration["RabbitMq:Password"] ?? "guest";
        cfg.Host(host, "/", h =>
        {
            h.Username(user);
            h.Password(pass);
        });
        cfg.ConfigureEndpoints(context);
    });
});

var host = builder.Build();
await host.RunAsync();
