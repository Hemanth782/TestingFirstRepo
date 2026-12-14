import { swagLabsUsers } from "../data/users";
import { expect, test } from "../fixtures/base";

test.describe("Swag Labs login", () => {
  test("standard shopper reaches the inventory", async ({ loginPage, inventoryPage }) => {
    await loginPage.open();
    await loginPage.signIn(swagLabsUsers.standard.username, swagLabsUsers.standard.password);
    await inventoryPage.expectReady();
  });

  test("locked-out shopper stays on the login page", async ({ page, loginPage }) => {
    await loginPage.open();
    await loginPage.signIn(swagLabsUsers.lockedOut.username, swagLabsUsers.lockedOut.password);
    await expect(loginPage.error()).toContainText(/locked out/i);
    await expect(page).toHaveURL(/saucedemo\.com\/?$/);
    await expect(page.getByTestId("inventory-container")).toHaveCount(0);
  });
});
