## Description
As a shopper, I want to sign in with my username and password so that I can see the products available to purchase.

The demo application is Swag Labs. The standard shopper is `standard_user`. The locked-out shopper is `locked_out_user`. Both use the password `secret_sauce`.

## Acceptance criteria
- When a shopper submits the standard username and password, the inventory page opens and the product list is visible.
- When a locked-out shopper submits a username and password, an error is shown and the inventory page does not open.
- When a shopper submits a username and leaves the password empty, an error is shown and the inventory page does not open.
- When a shopper leaves the username empty and submits a password, an error is shown and the inventory page does not open.

## Application
- Name: Swag Labs
- URL: https://www.saucedemo.com/
- Scenario: login

## Traceability
- Story id: SWAG-LOGIN-001
- Scenario: login
- In-scope flow: sign in, reach inventory, or remain on the login page with an error
