# Extension review and redesign plan

## Impeccable review

The primary task is to split a group order quickly. The review used the existing React screens in Brave with synthetic orders at 320, 360 and 480 CSS pixels, plus the supplied empty-state screenshot. The static detector scanned 13 files using pattern matching. Rendered checks found problems it missed.

| Area                                | Finding before redesign                                                                                                       | Planned change                                                                                                                                                             |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Split editor                        | With three people and just one item the completed view occupied 1,085 px. Names, charges and steppers came before the result. | Keep name entry, equal split and individual totals near the top. Place detailed adjustments below. Show any unallocated amount before declaring the split complete.        |
| Invoice                             | One item with fees occupied 635 px. Labels and nested panels compete with the action.                                         | Keep the total and primary split button in reach. Use compact receipt rows with expandable detail, distinct discounts, shared fees and explicit estimate or mismatch text. |
| Past and active orders              | An empty history goes back to the empty basket. Paging depends on scrolling. Rows count lines instead of units.               | Preserve the selected list, give empty history its own explanation, count physical units and offer keyboard-accessible paging.                                             |
| Empty basket                        | The two full-width buttons touch. There is no clear next step beyond retry.                                                   | Use a custom basket illustration, short instructions, a primary history action and separate quiet refresh.                                                                 |
| Unsupported site and permission     | Emoji vary by OS. The permission copy makes an overly broad network claim.                                                    | Offer a direct SnappFood link and explain access to that site in plain language.                                                                                           |
| Loading, session recovery and error | A spinner lacks status semantics. A raw error code gives little guidance.                                                     | Announce progress, distinguish session recovery from request errors, and describe the retry action.                                                                        |
| Settings                            | Privacy copy leads and settings sit below it. Confirmation and saved feedback lack hierarchy.                                 | Lead with the sharing preference, explain privacy, then isolate destructive actions with confirmation and accessible feedback.                                             |
| Popup and separate window           | All 16 popup cases overflowed at 320 px by 40 px. Scrollbars were globally hidden.                                            | Fit small windows, reserve header space for the pop-out action, and expose scrolling and focus.                                                                            |

## Delivery order

1. Establish shared type, spacing, brand marks, action styles and responsive layout.
2. Make people entry and equal splitting the shortest path. Keep item allocation and fee modes editable without changing billing or saved data.
3. Apply the same navigation, wording and interaction rules to history, status screens and settings.
4. Exercise fresh and saved groups, fractional shares, long names, warnings, empty lists and keyboard controls in Brave. Check that the distribution builds without added permissions or remote requests.

## Implementation and verification

![Brave showing the empty basket, receipt and completed split with synthetic order data](./redesign-brave.png)

Select «تقسیم صورتحساب», enter names such as «سارا، علی، مریم», press Enter and choose «تقسیم مساوی کل صورتحساب». Saved groups can skip name entry. The three totals fit in the 360 × 600 toolbar viewport. Detailed costs, shared charge settings and individual allocations remain available below.

- In an isolated Brave profile the unpacked extension read a simulated basket containing two products and three units. The three shares of 602,560 toman added up to 1,807,680 toman. The separate window retained the split.
- A past order of 478,000 toman reused the same three people. Its shares were 159,334, 159,333 and 159,333 toman. Empty history stayed on its own screen. Returning to the basket refreshed its contents.
- Settings saved the default fee mode, focused Cancel during deletion confirmation, accepted Escape and cleared only the isolated test profile’s extension data on confirmation.
- The rendered review covers 17 screen states at 320, 360 and 480 px. The 320 px stress cases use long mixed-script names and a ten-digit total. Automated accessibility checks cover the sampled states and do not replace screen-reader testing.

### Regression checks

1. Divide a single unit among three people. Remove one person's third, then add it back. The row should return to 1 / 1 and the unassigned balance should clear. Repeat with a zero-price item and check the remaining quantity warning.
2. Open an estimated invoice and one with a different server total. The relevant warning should remain visible after entering the split editor.
3. With existing allocations, choose an equal split, then cancel. Confirm the original shares remain. Repeat and accept to redistribute.
