import { expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const shots = process.env.SHOTS_DIR;
export async function shot(page: Page, name: string, project: string) {
  if (shots) {
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(200);
    await page.screenshot({ path: `${shots}/${project}-${name}.png`, fullPage: false });
  }
}
export async function axe(page: Page) {
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.length} (${v.nodes[0]?.target})`)).toEqual([]);
}
export const reviewer = (page: Page) => page.addInitScript(() => localStorage.setItem("tiaspi-settings", JSON.stringify({ preview: true, reviewer: "", dailyGoal: 20 })));

/** Answers whatever exercise is on screen (not necessarily correctly) and moves on. Returns false when finished. */
export async function step(page: Page): Promise<boolean> {
  if (await page.getByText(/You finished/).isVisible()) return false;
  const cont = page.getByRole("button", { name: /^(Continue|Finish)$/ });
  if (await cont.isVisible()) {
    await cont.click({ timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(80);
    return true;
  }
  const answers = page.getByRole("group", { name: "Answers" });
  if (await answers.isVisible()) await answers.getByRole("button").first().click();
  for (const name of ["Letters of the word"]) {
    const g = page.getByRole("group", { name });
    if (await g.isVisible()) await g.getByRole("button").first().click();
  }
  const bank = page.getByRole("group", { name: "Word bank" });
  if (await bank.isVisible()) {
    const n = await bank.getByRole("button").count();
    for (let k = 0; k < n; k++) await bank.getByRole("button").nth(k).click();
  }
  const coptic = page.getByRole("group", { name: "Coptic words" });
  if (await coptic.isVisible()) {
    const meanings = page.getByRole("group", { name: "Meanings" });
    const n = await coptic.getByRole("button").count();
    for (let a = 0; a < n; a++) {
      for (let b = 0; b < n; b++) {
        const left = coptic.getByRole("button").nth(a);
        if (await left.isDisabled()) break;
        await left.click();
        const right = meanings.getByRole("button").nth(b);
        if (!(await right.isDisabled())) await right.click();
      }
    }
  }
  const kbd = page.getByRole("group", { name: "Coptic keyboard" });
  if (await kbd.isVisible()) await kbd.getByRole("button").first().click();
  await page.getByRole("button", { name: "Check" }).click();
  return true;
}
export async function finishLesson(page: Page, shotPrefix?: { project: string }) {
  const seen = new Set<string>();
  await expect(page.getByRole("progressbar", { name: "Lesson progress" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^(Continue|Check)$/ })).toBeVisible();
  for (let n = 0; n < 120 && (await step(page)); n++) {
    if (shotPrefix) {
      for (const [label, name] of [["Match each word to its meaning", "match"], ["Put the words in order", "build"], ["Fill in the missing word", "gap"], ["What does this word mean?", "meaning"], ["The jinkim", "jinkim-intro"], ["Tap each letter that carries a jinkim", "spot-jinkim"]] as const) {
        if (!seen.has(name) && (await page.getByText(label, { exact: true }).isVisible())) {
          seen.add(name);
          await shot(page, `exercise-${name}`, shotPrefix.project);
          await axe(page);
        }
      }
    }
  }
  await expect(page.getByText(/You finished/)).toBeVisible();
}

