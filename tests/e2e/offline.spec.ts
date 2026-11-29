import { expect, test } from "@playwright/test";

test.describe("ClaimHaq E2E & Offline Verification", () => {
  test("runs 1-click Swift fixture, enforces ApprovalGate, works offline, and has zero console errors", async ({
    page,
    context,
  }) => {
    const pageErrors: string[] = [];
    const consoleErrors: string[] = [];

    page.on("pageerror", (err) => pageErrors.push(err.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        consoleErrors.push(msg.text());
      }
    });

    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto("/");

    // Verify 1-click fixture button and exact PKR 118,500 overcut
    await page.getByTestId("fixture-btn-swift-2022-takaful").click();
    await expect(page.getByTestId("hero-overcut-pkr")).toContainText(
      "PKR 118,500"
    );
    await expect(page.getByTestId("demo-mode-badge")).toBeVisible();

    // Verify no horizontal overflow on 360px mobile viewport
    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1
    );
    expect(hasOverflow).toBe(false);

    // ApprovalGate must start PENDING_REVIEW with Print/Copy disabled
    await expect(page.getByTestId("approval-status-badge")).toHaveText(
      "PENDING_REVIEW"
    );
    const printBtn = page.getByRole("button", {
      name: /Print Bilingual A4 Packet/i,
    });
    await expect(printBtn).toBeDisabled();

    // Approve & verify unlock
    await page
      .getByLabel(/I have verified the workshop figures/i)
      .check();
    await page
      .getByRole("button", { name: /Approve & Unlock Export/i })
      .click();
    await expect(page.getByTestId("approval-status-badge")).toHaveText(
      "USER_APPROVED"
    );
    await expect(printBtn).toBeEnabled();

    // Editing a draft resets approval back to PENDING_REVIEW
    const whatsappBox = page.getByLabel("English WhatsApp pushback draft");
    await whatsappBox.fill(
      (await whatsappBox.inputValue()) + " Please confirm."
    );
    await expect(page.getByTestId("approval-status-badge")).toHaveText(
      "PENDING_REVIEW"
    );
    await expect(printBtn).toBeDisabled();

    // Switch offline and run another fixture cleanly
    await context.setOffline(true);
    await page.getByTestId("fixture-btn-city-2024-zero-dep-igi").click();
    await expect(page.getByTestId("hero-overcut-pkr")).toBeVisible();
    await context.setOffline(false);

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });
});
