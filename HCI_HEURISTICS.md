# How the interface applies Nielsen's 10 heuristics

| # | Heuristic | Problem in the first version | What it does now | See it |
|---|---|---|---|---|
| 1 | Visibility of system status | Pages showed one spinner. Failed loads showed nothing | Loading outlines, cart count, checkout steps, order staircase, daily routine you tick off, "Only 3 left", offline bar | Order page, cart |
| 2 | Match with the real world | Dollar prices for cash on delivery in Pakistan. "State" and "ZIP" | Rupees, provinces, 0300 numbers. Skin types described by how skin feels | Routine finder, checkout |
| 3 | User control and freedom | No undo. Orders could not be cancelled. Back lost filters | Undo after every removal, cancel until shipped, Back undoes a filter, Escape closes any window | Cart, shop |
| 4 | Consistency and standards | Pink home page, blue shop, green checkout. Two different menus | One set of colours, one button, one form field, one menu on every page | Every page |
| 5 | Error prevention | The cart allowed more than the stock. The admin form offered categories the database rejects, so adding a product always failed | Quantity stops at stock, checks while typing, confirmation before anything permanent, warning before losing edits | Product, admin |
| 6 | Recognition, not recall | Icons without names. Address typed for every order | Suggestions with pictures, recent searches, visible filter chips, saved address, step number on each product | Search, checkout |
| 7 | Flexibility and efficiency | Sign-in needed just to browse | Guest browsing, add from the card, buy again, keyboard shortcuts, links that share a filtered view | Press `?` on a computer |
| 8 | Aesthetic and minimalist design | Floating hearts, gradients, invented statistics | One idea, the five-step staircase. Everything else stays quiet | Home page |
| 9 | Help users recover from errors | A wrong password reloaded the page and hid the message | Every error says what happened and what to do, beside the field, and keeps what was typed. An unfinished card payment can be paid again or changed to cash | Wrong password, or Back from the card page |
| 10 | Help and documentation | FAQ, shipping and returns links led to a 404 | Searchable help, hints beside fields, help linked from each order | Help page |

## Responsive design

| Screen | Layout |
|---|---|
| Phone, from 320 px | Floating bottom menu within thumb reach, step buttons above the products, filters in a bottom sheet, buy button always visible |
| Tablet, from 768 px | Full menu, three products per row, product picture beside its details |
| Computer, from 1024 px | Search always open, filters beside the products, summary stays in view while scrolling |

## Accessibility

- Works with a keyboard alone. Focus is always visible, and a skip link jumps to the content.
- Colours meet WCAG AA contrast in light and dark mode.
- Every field has a real label, and errors are read out by screen readers.
- Text size, colours and keyboard shortcuts can be changed. Motion stops if the device asks for less.

## To demonstrate in two minutes

1. Open **Routine finder**, choose a skin type, add the routine, then press **Undo**.
2. In the shop, add two filters and press Back.
3. Go to checkout as a guest, then sign in with a wrong password.
4. Type a 3-digit postal code and leave the field.
5. Place an order, then cancel it.
6. Pay by card with Stripe's test number, or press Back and change to cash.
7. Make the window narrow, then switch to dark mode.
