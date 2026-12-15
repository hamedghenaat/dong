# Dong order history — visual review

Captured in headless Brave with synthetic order and address data. The panels below are cropped to their bounds, with the original CSS pixel scale preserved. The comparison uses the same dates in both panels.

## Narrow popup

![Original on the left and revised on the right, both at a 320 px viewport](before-after.png)

The original 91 px text inputs overflowed by 8 px, hiding the final digit. The calendar buttons occupied separate gray boxes. Each date now shares a border and focus treatment with its calendar control. Tabular 13 px digits and tighter internal spacing leave 95 px for each text input. Both dates are fully visible. The shorter clear label keeps both actions on one line and reduces their height from 64 to 42 px.

## Alignment across sizes

![Revised filters at 320, 360 and 480 px from left to right](widths.png)

The category and address fields use the same right edge, height and chevron inset. Their left edges align with the end-date field and the primary action below. At all three widths the date pair divides the row equally with an 8 px gap. The start date is on the right. The calendar buttons sit at the trailing edge of each date. Long address labels stay inside the field.

| Viewport width | Category and address width | Each date including calendar | Date text overflow | Action height |
| -------------- | -------------------------- | ---------------------------- | ------------------ | ------------- |
| 320 px         | 262 px                     | 127 px                       | 0 px               | 42 px         |
| 360 px         | 302 px                     | 147 px                       | 0 px               | 42 px         |
| 480 px         | 402 px                     | 197 px                       | 0 px               | 42 px         |

## Calendar and results

![Midnight Persian calendar](calendar.png)

The calendar uses a Saturday-first Persian month grid. An outline marks today and a filled cell marks the selection. The buttons use the same midnight colors as the form.

![Filtered history with individual removable filters](results.png)

Applying the filters collapses the panel and keeps each selection visible and removable. The result row identifies the vendor, quantity and amount. Order identifiers stay out of both visible text and accessible labels.

The sample tests covered validation, combined search, pagination, going back from an invoice, no matches, clearing and retry. The filters use the category, address and date parameters from [SnappFood order history](https://snappfood.ir/orders/). The 19 category choices are a snapshot of the visible services in the site configuration. Changes to that catalog will need an update. A signed-in comparison with real history remains unverified because SnappFood limited SMS verification attempts.
