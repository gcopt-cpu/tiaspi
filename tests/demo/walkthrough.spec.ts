import { expect, test, type Page } from "@playwright/test";

const pause = (page: Page, ms = 1400) => page.waitForTimeout(ms);
async function scroll(page: Page, px: number) {
  await page.mouse.wheel(0, px);
  await pause(page, 900);
}

import fs from "node:fs";
const t0 = Date.now();
const chapters: { label: string; t: number }[] = [];
const mark = (label: string) => chapters.push({ label, t: Math.max(0, (Date.now() - t0) / 1000 - 0.5) });

test.afterAll(() => fs.writeFileSync("/tmp/tiaspi-demo-results/chapters.json", JSON.stringify(chapters)));

test("walkthrough", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("tiaspi-settings", JSON.stringify({ preview: true, reviewer: "", dailyGoal: 20 })));
  // path
  mark("The path");
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await pause(page, 2000);
  await scroll(page, 500);
  await scroll(page, 500);
  // unit 1 lesson
  mark("A letters lesson");
  await page.goto("/lesson/foundations-1/?n=0");
  await expect(page.getByText("New letter")).toBeVisible();
  await pause(page, 2200);
  for (let i = 0; i < 4; i++) {
    await page.getByRole("button", { name: "Continue" }).click();
    await pause(page, 1000);
  }
  // answer two questions
  for (let k = 0; k < 3; k++) {
    const answers = page.getByRole("group", { name: "Answers" });
    if (await answers.isVisible()) await answers.getByRole("button").nth(k % 2).click();
    else {
      const kbd = page.getByRole("group", { name: "Coptic keyboard" });
      const letters = page.getByRole("group", { name: "Letters of the word" });
      if (await letters.isVisible()) await letters.getByRole("button").first().click();
      else if (await kbd.isVisible()) await kbd.getByRole("button").first().click();
    }
    await pause(page, 700);
    await page.getByRole("button", { name: "Check" }).click();
    await pause(page, 1800);
    await page.getByRole("button", { name: /^(Continue|Finish)$/ }).click();
    await pause(page, 900);
  }
  // unit 5 words
  mark("A words lesson");
  await page.goto("/lesson/foundations-5/?n=0");
  await expect(page.getByText("New word")).toBeVisible();
  await pause(page, 2200);
  for (let i = 0; i < 6; i++) {
    await page.getByRole("button", { name: "Continue" }).click();
    await pause(page, 700);
  }
  for (let k = 0; k < 4; k++) {
    const answers = page.getByRole("group", { name: "Answers" });
    if (await answers.isVisible()) await answers.getByRole("button").first().click();
    const bank = page.getByRole("group", { name: "Word bank" });
    if (await bank.isVisible()) {
      const n = await bank.getByRole("button").count();
      for (let j = 0; j < n; j++) { await bank.getByRole("button").first().click(); await pause(page, 300); }
    }
    const coptic = page.getByRole("group", { name: "Coptic words" });
    if (await coptic.isVisible()) {
      await coptic.getByRole("button").first().click();
      await page.getByRole("group", { name: "Meanings" }).getByRole("button").first().click();
    }
    await pause(page, 900);
    const check = page.getByRole("button", { name: "Check" });
    if (await check.isEnabled()) await check.click();
    await pause(page, 1800);
    const next = page.getByRole("button", { name: /^(Continue|Finish)$/ });
    if (await next.isVisible()) await next.click();
    await pause(page, 800);
  }
  // dictionary
  mark("Dictionary");
  await page.goto("/dictionary/");
  await pause(page, 1000);
  await page.getByLabel("Search").pressSequentially("law", { delay: 180 });
  await pause(page, 1500);
  await page.getByRole("link", { name: /law/ }).first().click();
  await pause(page, 2200);
  await scroll(page, 600);
  await scroll(page, 600);
  // hymns
  mark("Hymns");
  await page.goto("/hymns/");
  await pause(page, 2000);
  await page.getByLabel("Search by English title").pressSequentially("Creed", { delay: 150 });
  await pause(page, 1500);
  await page.locator('ul a[href*="/hymns/view/"]').first().click();
  await pause(page, 2200);
  await scroll(page, 700);
  await scroll(page, 700);
  await scroll(page, 700);
  // liturgy
  mark("Liturgy track");
  await page.goto("/liturgy/");
  await pause(page, 2500);
  await scroll(page, 600);
  // review and studio
  mark("Review tool and recording studio");
  await page.goto("/review/");
  await pause(page, 2000);
  await page.goto("/studio/");
  await pause(page, 2500);
});
