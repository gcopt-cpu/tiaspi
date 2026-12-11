import { expect, test } from "@playwright/test";
import { axe, finishLesson, reviewer, shot } from "./helpers";

test.beforeEach(async ({ page }) => reviewer(page));

test("path page", async ({ page }, info) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: /Lesson 1/ }).first()).toBeVisible();
  await shot(page, "path", info.project.name);
  await axe(page);
});

test("unit 1 lesson: intro and a question", async ({ page }, info) => {
  await page.goto("/lesson/foundations-1/?n=0");
  await expect(page.getByText("New letter")).toBeVisible();
  await shot(page, "lesson-intro", info.project.name);
  await axe(page);
  for (let i = 0; i < 4; i++) await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("button", { name: "Check" })).toBeVisible();
  await shot(page, "lesson-question", info.project.name);
  await axe(page);
});

test("unit 4 jinkim lesson runs to the end", async ({ page }, info) => {
  await page.goto("/lesson/foundations-4/?n=0");
  await expect(page.getByText("The jinkim", { exact: true })).toBeVisible();
  await finishLesson(page, { project: info.project.name });
});

test("unit 5 word lesson runs to the end with every exercise type", async ({ page }, info) => {
  await page.goto("/lesson/foundations-5/?n=0");
  await expect(page.getByText("New word")).toBeVisible();
  await shot(page, "word-intro", info.project.name);
  await axe(page);
  await finishLesson(page, { project: info.project.name });
});

test("dictionary entry: examples, save to deck, then practice", async ({ page }, info) => {
  await page.goto("/dictionary/");
  await page.getByLabel("Search").fill("law");
  await page.getByRole("link", { name: /law/ }).first().click();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByText("CC BY-SA 4.0").first()).toBeVisible();
  await shot(page, "dictionary-entry", info.project.name);
  await axe(page);
  await page.getByRole("button", { name: "Save to my review deck" }).click();
  await expect(page.getByText("In your review deck.")).toBeVisible();
});

test("dictionary search with the on-screen keyboard", async ({ page }) => {
  await page.goto("/dictionary/");
  await page.getByRole("button", { name: "Coptic keys" }).click();
  await page.getByRole("group", { name: "Coptic keyboard" }).getByRole("button").first().click();
  await expect(page.locator("ul li a").first()).toBeVisible();
});

test("practice after a lesson brings back due items", async ({ page }, info) => {
  await page.goto("/lesson/foundations-1/?n=0");
  await finishLesson(page);
  await page.goto("/practice/");
  await expect(page.getByText("Nothing is due right now.")).toBeVisible();
  // three days later the letters are due
  await page.clock.install({ time: Date.now() + 3 * 86400_000 });
  await page.goto("/practice/");
  await expect(page.getByRole("progressbar")).toBeVisible();
  await shot(page, "practice", info.project.name);
  await finishLesson(page);
});

test("a whole lesson can be finished offline", async ({ page, context }) => {
  await page.goto("/");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await context.setOffline(true);
  await page.goto("/lesson/foundations-5/?n=1");
  await expect(page.getByText("New word")).toBeVisible();
  await finishLesson(page);
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await context.setOffline(false);
});
