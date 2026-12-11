import fs from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { axe, reviewer, shot, step } from "./helpers";
import { STUDIO_ROOT } from "../../playwright.config";

interface B { units: { id: string; items: string[] }[]; words: { id: string; text: string; gap_sentence_ids: string[] }[]; sentences: { id: string; groups: string[] }[] }
async function unit5(page: Page) {
  const b = (await page.evaluate(() => fetch("/content/preview.json").then((r) => r.json()))) as B;
  const ids = b.units.find((u) => u.id === "foundations-5")!.items.slice(0, 6);
  const words = ids.map((id) => b.words.find((w) => w.id === id)!).filter(Boolean);
  const withGap = words.find((w) => w.gap_sentence_ids.length > 0)!;
  const sentence = b.sentences.find((s) => s.id === withGap.gap_sentence_ids[0])!;
  return { word: words[0], sentence };
}

async function recordTake(page: Page, targetId: string, project: string, shotName?: string) {
  await page.goto(`/studio/?target=${encodeURIComponent(targetId)}`);
  await expect(page.getByRole("button", { name: "Record", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Record", exact: true }).click();
  await expect(page.getByText("Recording. Say the item once")).toBeVisible();
  await page.waitForTimeout(2200);
  await page.getByRole("button", { name: "Stop" }).click();
  await expect(page.getByRole("img", { name: "Waveform after trimming and levelling" })).toBeVisible();
  if (shotName) {
    await shot(page, shotName, project);
    await axe(page);
  }
  await page.getByRole("button", { name: "Keep take" }).click();
  await expect(page.getByText("Kept and saved to content/audio/incoming.")).toBeVisible();
}

async function runUntil(page: Page, text: string) {
  await expect(page.getByRole("button", { name: /^(Continue|Check)$/ })).toBeVisible();
  for (let n = 0; n < 80; n++) {
    if (await page.getByText(text, { exact: true }).isVisible()) return;
    if (!(await step(page))) break;
  }
  await expect(page.getByText(text, { exact: true })).toBeVisible();
}

test.beforeEach(async ({ page }) => reviewer(page));

test("studio take: kept, saved to disk, played in the lesson, compared with read-aloud", async ({ page }, info) => {
  await page.goto("/");
  const { word } = await unit5(page);
  await recordTake(page, word.id, info.project.name, "studio");
  const saved = fs.readdirSync(`${STUDIO_ROOT}/content/audio/incoming`).filter((f) => f.includes(word.id.replace(/[^A-Za-z0-9_.-]/g, "_")));
  expect(saved.some((f) => f.endsWith(".wav")) && saved.some((f) => f.endsWith(".json"))).toBe(true);
  await expect(page.getByText("Kept takes (1)")).toBeVisible();

  await page.goto("/lesson/foundations-5/?n=0");
  await expect(page.getByRole("button", { name: "Play, normal speed" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Play, slow" })).toBeVisible();
  await shot(page, "word-intro-audio", info.project.name);
  await runUntil(page, "Read it aloud");
  await page.getByRole("button", { name: "Record yourself" }).click();
  await page.waitForTimeout(1500);
  await page.getByRole("button", { name: "Stop" }).click();
  await expect(page.getByRole("img", { name: "Waveform of your recording" })).toBeVisible();
  await expect(page.getByRole("img", { name: "Waveform of the reference recording" })).toBeVisible();
  await expect(page.getByText("Tiaspi does not score your pronunciation.", { exact: false })).toBeVisible();
  await shot(page, "read-aloud", info.project.name);
  await axe(page);
});

test("timing tool marks each word and the lesson highlights it", async ({ page }, info) => {
  await page.goto("/");
  const { sentence } = await unit5(page);
  await recordTake(page, sentence.id, info.project.name);
  await page.goto("/studio/timing/");
  await page.getByRole("button", { name: "Start", exact: true }).click();
  for (let k = 0; k < sentence.groups.length; k++) {
    await page.getByRole("button", { name: /^Tap: word/ }).click();
    await page.waitForTimeout(120);
  }
  await expect(page.getByRole("button", { name: "All words marked" })).toBeVisible();
  await shot(page, "timing", info.project.name);
  await axe(page);
  await page.getByRole("button", { name: "Save timings" }).click();
  await expect(page.getByText("Saved to content/audio/timings.", { exact: false })).toBeVisible();
  expect(fs.readdirSync(`${STUDIO_ROOT}/content/audio/timings`).length).toBeGreaterThan(0);

  await page.goto("/lesson/foundations-5/?n=0");
  await runUntil(page, "Listen and follow, then say it");
  await page.getByRole("button", { name: "Play and follow", exact: true }).click();
  await expect(page.locator("[data-current]")).toBeVisible({ timeout: 4000 });
  await shot(page, "follow-along", info.project.name);
  await axe(page);
});

test("liturgy track shows its structure and no text before the edition", async ({ page }, info) => {
  await page.goto("/liturgy/");
  await expect(page.getByText("This track is waiting for the reviewed liturgy edition.", { exact: false })).toBeVisible();
  await expect(page.getByText("Responses, part 4")).toBeVisible();
  expect(await page.locator('[lang="cop"]').count()).toBe(0);
  await shot(page, "liturgy", info.project.name);
  await axe(page);
  await page.goto("/lesson/liturgy-1/");
  await expect(page.getByText("This part of the Liturgy track waits for the reviewed liturgy edition.")).toBeVisible();
});

test("hymns: list, open one, church credit shown", async ({ page }, info) => {
  await page.goto("/hymns/");
  await expect(page.getByText("tasbeha.org, St. Mark Coptic Orthodox Church", { exact: false }).first()).toBeVisible();
  await shot(page, "hymns", info.project.name);
  await axe(page);
  await page.locator('ul a[href*="/hymns/view/"]').first().click();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator('main p[lang="cop"]').nth(1)).toBeVisible();
  await expect(page.getByRole("link", { name: "This hymn on tasbeha.org" })).toBeVisible();
  await page.getByLabel(/Latin spelling/).check();
  await shot(page, "hymn", info.project.name);
  await axe(page);
});
