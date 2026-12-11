import { expect, test } from "@playwright/test";
import { axe, finishLesson, reviewer, shot, step } from "./helpers";

test.beforeEach(async ({ page }) => {
  await reviewer(page);
});

test("path shows Conversation beside Foundations", async ({ page }, info) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Conversation", level: 2 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Foundations", level: 2 })).toBeVisible();
  await expect(page.getByText("St. Mark Coptic Orthodox Church").first()).toBeVisible();
  await shot(page, "path-conversation", info.project.name);
  await axe(page);
});

test("first conversation lesson: tip, new words, practice, finish", async ({ page }, info) => {
  await page.goto("/lesson/conversation-1/?n=0");
  await expect(page.getByText("Learn Coptic course on tasbeha.org")).toBeVisible();
  await shot(page, "conversation-tip", info.project.name);
  await axe(page);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText(/^New (word|phrase)$/)).toBeVisible();
  await expect(page.getByText(/Reading on tasbeha.org/)).toBeVisible();
  await shot(page, "conversation-intro", info.project.name);
  await axe(page);
  await finishLesson(page);
});

test("greetings lesson asks for a reply", async ({ page }, info) => {
  // lesson 2-9 is the last unit; its second lesson includes reply-to-a-line exercises
  await page.goto("/lesson/conversation-16/?n=1");
  await expect(page.getByRole("progressbar", { name: "Lesson progress" })).toBeVisible();
  let found = false;
  for (let n = 0; n < 40 && !found; n++) {
    if (await page.getByText("Someone says to you").isVisible()) {
      found = true;
      await shot(page, "conversation-reply", info.project.name);
      await axe(page);
      await page.getByRole("group", { name: "Answers" }).getByRole("button").first().click();
      await page.getByRole("button", { name: "Check" }).click();
      await expect(page.getByText(/^(Right|Not quite)\.$/)).toBeVisible();
      await expect(page.getByText(/Learn Coptic lesson/)).toBeVisible();
      await axe(page);
      break;
    }
    if (!(await step(page))) break;
  }
  expect(found).toBe(true);
});

test("section review: write it in Coptic and translate it", async ({ page }, info) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Review this section" }).first()).toBeVisible();
  await page.goto("/lesson/conversation-review-2/?n=0");
  await expect(page.getByRole("progressbar", { name: "Lesson progress" })).toBeVisible();
  const seen = new Set<string>();
  for (let n = 0; n < 60; n++) {
    for (const [label, name] of [["Write this in Coptic", "type"], ["Translate this into English", "translate"]] as const) {
      if (!seen.has(name) && (await page.getByText(label, { exact: true }).isVisible())) {
        seen.add(name);
        await shot(page, `conversation-${name}`, info.project.name);
        await axe(page);
      }
    }
    if (!(await step(page))) break;
  }
  expect([...seen].sort()).toEqual(["translate", "type"]);
  await expect(page.getByText(/You finished/)).toBeVisible();
});
