# Changelog

All notable changes to Expense Tracker. Versions follow [Semantic Versioning](https://semver.org/). The Android APK's version name is this version plus the build number (1.3.0 build 9 is `1.3.0.9`).

## 1.3.0 (2027-01-01)

### Added

- **Scan receipts.** Add expense has **Scan receipt** (camera) and **From photos**. The app reads the receipt on the phone (no internet, no upload) and fills in the total, date, shop name and a likely category for you to check and save. It takes the grand total, not the subtotal or tax lines, reads dates day first (23/10/2026, 23-10-26, 23 Oct 2026), and prefers your own category names over its built-in keywords.
- **Share a receipt to the app.** From the gallery or WhatsApp, Share → Expense Tracker opens a new expense and reads the photo. This works in the Android app (a share intent) and in the installed web app (Web Share Target).

### Fixed

- **People: noting a debt changed "Money you have".** Noting "I owe them" *added* the amount to your total, and "They owe me" *took it off*, because the "money changed hands" box was ticked by default. A debt is now only a note unless you tick **I handed them this money just now** (or **They handed me this money just now**). Paying a debt back still moves your money by default, and the confirmation says when your total changed. Debts noted before this version keep the setting they were saved with: open one and untick the box if it should not have moved your money.
- People entries without a note are titled "Lent to …" / "Borrowed from …" instead of repeating the button labels.

### Internal

- The text recognition engine (Tesseract.js) and its English model ship with the app, about 6 MB more in the APK. The web app caches them the first time you scan rather than on first visit.
- The Android APK asked for `eng.traineddata.gz`, which Android's packaging unzips and renames, so scanning there would have failed. It now asks for the unzipped file.
- Small receipt photos are enlarged before reading; on GitHub's build server small print was misread (294.00 as 294.60).
- Tests pin the clock to mid-month, so they no longer fail on the 1st of a month.
- The build workflow runs on Ubuntu 24.04: on 26.04, Playwright 1.56 cannot install its browser.

## 1.2.0

### Added

- **People**: money a friend has to give you back (**They owe me**) and money you have to give someone (**I owe them**), with full or partial payments back, a settled list, and totals on Home.
- **Tracker** tab, replacing Stats. **Daily**: what you spent on a day against a usual day, the day's entries, a daily limit from your monthly budget and the last 7 days. **Monthly**: a calendar of each day's spending, plus budgets, categories and six months of history.
- "Spent today" on Home. Settings moved to a gear at the top of each screen.

### Fixed

- Home hid the "To get back / To give" totals when there were debts but no expenses yet.

## 1.1.0

### Added

- **Money you have**: a running total with **Add money** and **Add expense**, the balance left after each entry, a way to correct the total after counting cash, and a CSV "Balance after" column.
- **Savings**: log a craving you skipped (a ₹30 chocolate cake) and its price counts as saved, with one-tap repeats.
- A single-file online preview build (`npm run build:demo`).

### Fixed

- The app no longer crashes where the browser blocks storage, and navigation keeps working where history changes are refused.

## 1.0.0

- First release: expenses and income with categories, History with search and filters, Stats, monthly and per-category budgets, backup and restore, CSV export, any currency, light and dark themes. Installs as a web app (works offline) or as an Android APK built by GitHub Actions.
