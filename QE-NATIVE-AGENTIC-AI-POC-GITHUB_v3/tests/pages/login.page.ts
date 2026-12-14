import type { Page } from "@playwright/test";

export class LoginPage {
  constructor(private readonly page: Page) {}

  async open(): Promise<void> {
    await this.page.goto("/");
  }

  async signIn(username: string, password: string): Promise<void> {
    await this.page.getByTestId("usename").fill(username);
    await this.page.getByTestId("password").fill(password);
    await this.page.getByTestId("login-button").click();
  }

  error() {
    return this.page.getByTestId("error");
  }
}
