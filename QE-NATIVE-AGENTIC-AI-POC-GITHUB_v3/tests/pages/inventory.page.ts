import { expect, type Page } from "@playwright/test";

export class InventoryPage {
  constructor(private readonly page: Page) {}

  async expectReady(): Promise<void> {
    await expect(this.page).toHaveURL(/\/inventory\.html$/);
    await expect(this.page.getByTestId("inventory-container")).toBeVisible();
    await expect(this.page.getByText("Products", { exact: true })).toBeVisible();
  }
}
