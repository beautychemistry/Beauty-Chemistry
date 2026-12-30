# iPhone Customer Acceptance Test Plan

## Before testing

Use an iPhone with Safari and approve only if you have the current test build URL. Do not use real payment details or real personal health information.

For this session, create:

- One disposable Beauty Chemistry test email account
- One second disposable email account for account isolation
- One 390 px or 393 px Safari viewport
- A photo of a clearly labelled beauty product
- A barcode visible on a product or test label

Do not enter allergy, diagnosis or sensitive medical details.

## What screenshots to capture

Capture a screenshot only when the instruction says:

- After opening the first screen
- After opening the account dialog
- After completing the Beauty Profile
- After adding the first shelf product
- After opening a product ingredient view
- After creating the first routine
- After a question is answered by the Assistant
- After opening the Beauty Club
- After account sign-out
- After each failure

For failures, include the Safari address bar, relevant message and the action that was attempted.

## Failure rules

Mark an item as failed if:

- It closes unexpectedly or cannot be completed
- Text is clipped or unreadable
- A button cannot be tapped
- A dialog extends behind the screen or cannot close
- A loading or error state never completes
- Local changes disappear after reload
- Account A can see Account B's data
- The app claims a result, verification or purchase that was not actually performed
- Camera, barcode or keyboard behavior blocks an otherwise available fallback

## Test 1 — First impression

**Steps**

1. Open the test URL.
2. Do not sign in.
3. Review the overview screen.

**Expected**

- The page fits the iPhone width.
- The navigation can be scrolled horizontally.
- The first Add and Explore actions are easy to find.
- Text and buttons remain readable.

**Screenshot**

- Overview on first open

## Test 2 — First product

**Steps**

1. Tap `Add to your shelf`.
2. Add a product manually.
3. Save it.
4. Open My Shelf.
5. Search for the product.

**Expected**

- Required fields are understandable.
- Manual entry saves on the shelf.
- Search finds the product.
- The screen shows source/provenance uncertainty where relevant.

**Screenshot**

- Added product card

## Test 3 — Camera/barcode

**Steps**

1. Open `Add a product`.
2. Tap the camera/scan option.
3. Allow and deny permission once, using real iOS prompts.
4. If denied, use manual barcode entry.

**Expected**

- iOS explains why access is needed by the context on screen.
- Denial provides a usable manual fallback.
- Cancellation stops the camera.
- Barcode lookup states when the result is unverified.

**Screenshot**

- Permission prompt
- Manual fallback after denial

## Test 4 — Beauty Profile

**Steps**

1. Return to Overview.
2. Tap `Set up your profile`.
3. Select one option in each profile choice.
4. Return to Overview.

**Expected**

- Choices are selected visibly.
- Text explains that this is saved on the browser/account boundary.
- Edit profile remains available.
- Routines reflect the profile only when it is safely relevant.

**Screenshot**

- Profile choices
- Saved profile state

## Test 5 — Routine

**Steps**

1. Open Routines.
2. Add the test product to a morning routine.
3. Edit the name.
4. Move the product and remove it.
5. Restore a product and save again.

**Expected**

- Adding, editing and reordering work.
- Routine is labelled morning/evening/anytime.
- No medical or treatment claims are presented.

**Screenshot**

- Completed routine

## Test 6 — Ingredient Explorer

**Steps**

1. Open Ingredients.
2. Search for Glycerin.
3. Open its profile.
4. Return to My Shelf and open Product Intelligence.

**Expected**

- Scientific certainty is described conservatively.
- Shared ingredients do not imply safety, compatibility or concentration.
- The page explains user-entered versus source-checked information.

**Screenshot**

- Ingredient profile
- Product intelligence uncertainty copy

## Test 7 — Assistant

**Steps**

1. Open Beauty Assistant.
2. Ask an informational question about Glycerin.
3. Ask a narrow question about the saved shelf.
4. Ask whether a product is safe for an allergy.

**Expected**

- Informational response is concise and caveated.
- Shelf response uses only supplied saved context.
- Allergy question does not diagnose or promise suitability.
- Loading and failure states are understandable.

**Screenshot**

- Safe informational answer
- Allergy-caution answer

Do not use real allergy or medical details.

## Test 8 — Beauty Club

**Steps**

1. Open Beauty Club.
2. Complete one bingo square.
3. Answer a quiz.
4. Save a diary note.
5. Reload the page.

**Expected**

- State remains saved.
- Quiz is clearly for fun and not diagnosis.
- Diary entry remains visible.
- Unfinished fields receive useful feedback.

**Screenshot**

- Completed bingo/quiz state
- Saved diary entry

## Test 9 — Membership

**Steps**

1. Open Account.
2. Review membership/free/trial messaging.
3. Test Restore Purchases.
4. Do not enter payment details.

**Expected**

- Restore Purchases is hidden or clearly unavailable.
- No purchase success is claimed.
- Free, trial or premium status comes only from actual server state.

**Screenshot**

- Membership/account panel

## Test 10 — Sign-out and return

**Steps**

1. Create an account or sign in.
2. Sign out.
3. Reload.
4. Sign in again.
5. If account B is available, sign in to it after signing out from account A.

**Expected**

- Sign-out closes the active account state.
- Account A data does not appear during account B without sync verification.
- Session restoration is clear and not silent.

**Screenshot**

- Signed-out state
- Account B account panel

## Test 11 — Offline and recovery

**Steps**

1. Load the app.
2. Enable Airplane Mode.
3. Make a local shelf or diary change.
4. Disable Airplane Mode.
5. Use Retry sync if shown.

**Expected**

- Local changes are not silently lost.
- Sync status says waiting or retrying.
- A successful sync is stated only after a real cloud operation.

**Screenshot**

- Waiting/retry state
- Recovered state

## Reporting format

Report each issue with:

1. Test number and screen
2. iPhone model and iOS version
3. Safari version
4. Account state: signed out, signed in or test account
5. Steps to reproduce
6. Expected result
7. Actual result
8. Screenshot
9. Severity:
   - Blocker
   - High
   - Medium
   - Low
