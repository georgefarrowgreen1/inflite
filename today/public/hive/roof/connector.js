export const connector = {
  app: "hive", name: "Hive", icon: "spark", href: "/hive/",
  sections: [["conversations", "Conversations", "/hive/#conversations"]],
  files: ["/hive/roof/connector.js", "/hive/roof/module.js", "/hive/roof/template.js", "/hive/roof/native.js", "/hive/assets/app.js", "/hive/assets/style.css", "/hive/roof/workspace.css", "/hive/roof/intent.js", "/hive/roof/weather-intent.js", "/hive/roof/local-data.js", "/hive/roof/local-actions.js", "/hive/roof/local-intelligence.js", "/hive/roof/local-capabilities.js", "/hive/roof/local-model.js", "/hive/roof/local-router.js", "/hive/roof/local-plan.js", "/hive/roof/local-recovery.js", "/hive/roof/local-storage.js", "/hive/roof/local-device.js"],
  lazy: ["/hive/roof/activity.js", "/hive/roof/handoffs.js", "/hive/roof/ride-watch.js", "/hive/roof/ride-watch-entries.js", "/hive/roof/follow-through.js", "/hive/roof/local-answers.js", "/hive/roof/local-tool.js", "/hive/roof/day-insights.js", "/hive/roof/local-private.js", "/hive/roof/local-goals.js", "/hive/roof/local-cards.js", "/hive/roof/local-planner.js", "/hive/roof/local-assistant.js", "/hive/roof/local-history.js"],
  async mountDay(root, host) {
    const {mountDayInsights} = await import("./day-insights.js");
    if (!host.signal.aborted) mountDayInsights(root,host);
  },
  async resumeDownloads(signal) {
    if (signal?.aborted) return;
    const { watchWriting } = await import("./local-storage.js");
    watchWriting(signal);
  },
  shares: { screens: "Hive conversations" },
};
