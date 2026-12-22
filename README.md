# Föreningens Biljett- & Swish-bokningssystem

Ett komplett, skräddarsytt system för biljettbokning, Swish-betalning (Sandbox & Produktion) och tvåstegs QR-scanning för **Entré** och **Matutlämning**.

---

## 💡 Varför inte Google Forms eller Luma?

1. **Luma:** Stödjer endast Stripe (kortbetalningar) och saknar stöd för Swish Handel / Swish eCommerce API. Dessutom stödjer Luma inte separata check-ins för både entré och mat med röd varning vid dubbelscanning.
2. **Google Forms:** Kan inte stoppa formulärinlämning baserat på en genomförd Swish-betalning (folk kan fylla i formuläret utan att betala), kan inte generera unika dynamiska QR-koder med separat verifiering för entré vs mat.

Denna lösning kombinerar en snygg, mobilanpassad inbjudningssida (som Luma) med direkt Swish Sandbox/Produktions-integration och en dedikerad personalscanner.

---

## 🚀 Funktioner

1. **Anmälan & Bokning (`/index.html`)**
   - Gästen fyller i Förnamn, Efternamn, E-post och Telefonnummer för Swish.
   - **Prisberäkning:**
     - Inträde + Mat (Standard): **100 SEK**
     - Tillval Extra Smörgås: **+30 SEK** (Totalt: **130 SEK**)
   - Direktkoppling till Swish.

2. **Swish Sandbox & Demoläge**
   - Färdigt Swish Sandbox-stöd med testnummer `1231181189`.
   - Inbyggd **1-klicks Sandbox-simulator** så att du kan testa hela flödet direkt i webbläsaren utan att behöva en fysisk test-BankID-app!

3. **Digital Biljett & QR-kod (`/ticket.html`)**
   - Skapas automatiskt vid godkänd betalning.
   - Innehåller unik biljett-ID, gästens namn, vad som ingår (standardmat eller extra smörgås) och en unik QR-kod.
   - Skickar automatisk e-postbekräftelse med biljettlänk.

4. **Personalscanner med Mobilkamera (`/scanner.html`)**
   - Personalen öppnar sidan direkt i webbläsaren på sin mobiltelefon (ingen app behövs installeras).
   - Två lägen:
     - 🚪 **1. Entré (Insläpp):**
       - Första scanningen: **GRÖNT** – "GODKÄND - VÄLKOMMEN IN!".
       - Andra scanningen: **RÖTT** – "NEKAD: REDAN INSLÄPPT!".
     - 🍽️ **2. Matutlämning & Kök:**
       - Första scanningen: **GRÖNT** – "GODKÄND - LÄMNA UT MAT!". Visar tydligt om gästen köpt extra smörgås (`🥪 Extra smörgås ska ges!`).
       - **OPS! Andra scanningen:** **STOR RÖD VARNING** – *"OPS! MATEN ÄR REDAN UTHÄMTAD! Hämtades kl XX:XX! Ge INTE ut mer mat!"* med varningsljud!

5. **Arrangörsöversikt (`/admin.html`)**
   - Realtidsstatistik över sålda biljetter, intäkter (SEK), antal insläppta och antal portioner utlämnade.
   - Lista över alla gäster med direktlänkar och logg över skickade bekräftelsemail.

---

## 🏃 Kom igång

### 1. Starta servern
```bash
npm start
# eller
node server.js
```

### 2. Öppna i webbläsaren
- **Bokningssida (Gäster):** [http://localhost:3000](http://localhost:3000)
- **Personalscanner (Personal):** [http://localhost:3000/scanner.html](http://localhost:3000/scanner.html)
- **Arrangörsöversikt (Admin):** [http://localhost:3000/admin.html](http://localhost:3000/admin.html)

---

## 🧪 Köra ett snabbt test från terminalen
Du kan när som helst köra:
```bash
node test.js
```
Detta kör ett komplett automatiskt test som bokar en biljett med extra smörgås (130 kr), simulerar Swish-godkännande, scannar entré 2 gånger och scannar maten 2 gånger för att verifiera den röda varningen.
