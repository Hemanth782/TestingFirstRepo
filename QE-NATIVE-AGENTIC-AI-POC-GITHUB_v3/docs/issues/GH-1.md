# GH-1: First Issue for the check

- URL: https://github.com/Hemanth782/TestingFirstRepo/issues/1
- State: open
- Author: Hemanth782
- Labels: none
- Assignees: none
- Created: 2026-12-14T14:27:36Z
- Updated: 2026-12-14T14:27:36Z

## Body

## Acceptance criteria

- When a shopper signs with the registered email and correct password from the test data, searches for "iphone 18 pro", and opens a phone from the results, the product page shows a price in ₹ that matches the price on the results page, and the header shows "Hello, <name>".

## Application
- Name: Amazon India
- URL: https://www.amazon.in/

## Acceptance criteria review

1 acceptance criteria found. 5 gap(s):

- **medium** · Description: No description of who needs this and why. Fix: Add a "## Description" section: "As a <role>, I want to <action> so that <outcome>."
- **medium** · Application: Application Scenario is missing. Fix: Add "- Scenario: ..." under "## Application".
- **medium** · Test data: Sign-in is needed but the test data has no username or password. Fix: Say where the credential is kept (for example a CI secret). Do not paste real passwords into the issue.
- **low** · AC1: Contains an unresolved <placeholder>. Fix: Say how the value is determined, e.g. the name from the test data.
- **low** · Acceptance criteria: No negative or error-path criterion. Fix: Add at least one criterion for invalid input or a failure case.
