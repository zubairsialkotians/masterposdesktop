# MasterPOS Desktop

MasterPOS for Windows (and Mac). Every screen and all logic come from the MasterPOS app in `../masterpos`. The same code runs on phones, tablets and the desktop, so a feature or fix made there reaches the desktop with the next build.

## What the desktop adds
- **Look:** the desktop POS look, deep green on black, set by `EXPO_PUBLIC_DESKTOP=1` (`masterpos/theme.js`).
- **Two ways of taking orders**, switched on the shop screen:
  - **Visual:** picture cards.
  - **Table / list:** rows made for the keyboard. Type a name or item code, use ↑ ↓ to choose a row, and press Enter to add it.
- **Barcode / QR scanners:** USB and Bluetooth scanners work anywhere on the shop and Return screens. Scanning adds the item whose **item code (SKU)** matches. Put the barcode in each item's SKU field (Items → item → SKU).
- **Keyboard:** F2 checkout · F4 switch view · Esc back · F5 reload · F11 full screen.
- **Printing:** in My account → Printer, choose the computer's printer once. After that, bills and return slips print straight away with no print window. A4 and 58/80 mm receipt rolls are supported.
- **Offline:** works with no internet. Orders and returns are kept on the computer and sent when the internet is back; this needs the menu saved on the computer.

## Commands
```bash
npm install          # once
npm run web          # build ../masterpos for the desktop into ./app
npm start            # open it
npm run dist         # Windows installer → release/MasterPOS Setup x.y.z.exe
```
Development with live reload: run `npx expo start --web --port 8087` in `../masterpos`, then run `npm run dev` here.

Electron 22 is used on purpose: it is the last version that still runs on Windows 7 and 8.
