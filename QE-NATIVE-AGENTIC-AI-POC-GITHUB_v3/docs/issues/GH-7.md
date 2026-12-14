# GH-7: Amazon Add to Cart

- URL: https://github.com/Deepumilky/marlabsAI/issues/7
- State: open
- Author: Ajith-marlabs
- Labels: none
- Assignees: none
- Created: 2026-12-14T08:02:02Z
- Updated: 2026-12-14T08:35:09Z

## Body

## Description
As a user, I want to open Amazon so that I can view its home page and add the products to cart.

## Acceptance criteria

AC1 | Given a shopper signs in at using the registered email and password from the test data, when they search for "iphone 18 pro" and open a phone from the results, then the product page displays the same price in ₹ as the results page, and the header displays "Hello, <name>".

AC2 | Given the shopper is on that product page, when they select "Add to Cart", then a confirmation is displayed, the header cart count increases by 1, and the cart shows the same phone at the same price with quantity 1 and a subtotal equal to the price.

Test Data:
Username: hemanth.ck987@gmail.com


## Application
- Name: Amazon
- URL:  https://www.amazon.in/
- Scenario: Follow the Acceptance Criteria

## Acceptance criteria review

2 acceptance criteria found. 3 gap(s):

- **medium** · Test data: Sign-in is needed but the test data has no password. Fix: Say where the credential is kept (for example a CI secret). Do not paste real passwords into the issue.
- **low** · AC1: Contains an unresolved <placeholder>. Fix: Say how the value is determined, e.g. the name from the test data.
- **low** · Acceptance criteria: No negative or error-path criterion. Fix: Add at least one criterion for invalid input or a failure case.
