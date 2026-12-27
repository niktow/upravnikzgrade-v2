# PWA Setup za Upravnik Portal

## ✅ Šta je već urađeno:

### 1. **Manifest File** (`/public/manifest.json`)
- ✓ Osnovne PWA informacije (naziv, opis, boje)
- ✓ Definisane ikonice (PNG i SVG formati)
- ✓ Screenshots za install prompt
- ✓ Kategorije i shortcuts

### 2. **HTML Konfiguracija** (`index.html`)
- ✓ PWA meta tagovi
- ✓ Apple mobile web app tagovi
- ✓ Theme color
- ✓ Manifest link
- ✓ Apple touch icon

### 3. **Service Worker** (`/public/service-worker.js`)
- ✓ Cache strategija (cache first za assets, network first za API)
- ✓ Offline podrška
- ✓ API isolation (API pozivi nisu cacheirani)

### 4. **Service Worker Registracija** (`src/main.tsx`)
- ✓ Registracija pri učitavanju aplikacije

---

## 📁 Potrebne ikonice i slike

Trebam da napraviš PNG ikonice od logo_stambena_zajednica.svg:

### **Ikonice (minimalno)**:
| Datoteka | Veličina | Namjena |
|----------|---------|---------|
| `icon-192.png` | 192x192px | Home screen, web app |
| `icon-512.png` | 512x512px | Splash screen, Android |
| `icon-192-maskable.png` | 192x192px | Adaptive icon (Android) |
| `icon-512-maskable.png` | 512x512px | Adaptive icon (Android) |

**Maskable ikonice**: Trebaju biti isto kao obične, ali sa sigurnom zonom (80% centralnog sadržaja)

### **Screenshots (opciono, ali preporučeno)**:
| Datoteka | Veličina | Namjena |
|----------|---------|---------|
| `screenshot-540x720.png` | 540x720px | Mobilni view |
| `screenshot-1280x720.png` | 1280x720px | Desktop view |

---

## 🎨 Kako napraviti ikonice:

### **Opcija 1: Online converter** (najjednostavnije)
1. Idi na https://www.pngquant.org/ ili https://cloudconvert.com/
2. Upload logo_stambena_zajednica.svg
3. Pretvori u PNG sa željenom veličinom
4. Sačuvaj kao `icon-192.png`, `icon-512.png` itd.

### **Opcija 2: ImageMagick** (ako imaš instaliran):
```bash
magick convert logo_stambena_zajednica.svg -density 300 icon-192.png
magick convert logo_stambena_zajednica.svg -density 300 -resize 512x512 icon-512.png
```

### **Opcija 3: Python + PIL**:
```python
from PIL import Image
from io import BytesIO
import requests

# Ako koristiš lokalnu datoteku
img = Image.open('logo_stambena_zajednica.svg')
img.save('icon-192.png', size=(192, 192))
img.save('icon-512.png', size=(512, 512))
```

### **Opcija 4: Node.js sharp** (ako želiš u build procesu):
```bash
npm install sharp
```

```javascript
const sharp = require('sharp');

sharp('frontend/public/logo_stambena_zajednica.svg')
  .resize(192, 192)
  .png()
  .toFile('frontend/public/icon-192.png');
```

---

## 📍 Lokacije datoteka

```
frontend/
├── public/
│   ├── manifest.json ✓
│   ├── service-worker.js ✓
│   ├── logo_stambena_zajednica.svg ✓
│   ├── icon-192.png (TREBAM)
│   ├── icon-512.png (TREBAM)
│   ├── icon-192-maskable.png (TREBAM)
│   ├── icon-512-maskable.png (TREBAM)
│   ├── screenshot-540x720.png (OPCIONO)
│   └── screenshot-1280x720.png (OPCIONO)
├── src/
│   ├── main.tsx ✓ (sa SW registracijom)
│   └── ...
└── index.html ✓
```

---

## 🧪 Testiranje PWA

1. **Build aplikaciju**:
   ```bash
   npm run build
   ```

2. **Provjeri da je sve OK**:
   - Otvori DevTools → Application → Manifest
   - Provjeri da se Service Worker registruje
   - Provjeri Cache Storage

3. **Testiraj offline modus**:
   - DevTools → Network → Offline checkbox
   - Aplikacija bi trebala da radi

4. **Install prompt**:
   - Kada je PWA pravilno konfigurirana, korisnik bi trebao da vidi "Install app" dugme
   - U Chrome: Adresa bar → Install icon
   - Na mobilnom: "Add to Home Screen"

---

## ⚙️ Optimizacije (opciono kasnije)

- [ ] Webp verzije slika za manje veličine
- [ ] Kompresija PNG ikonika
- [ ] Splash screens za iOS
- [ ] Dark mode ikonice ako trebaju
- [ ] Push notifications (ako trebalo kasnije)

---

## 📝 Checklist za završetak

- [ ] Napravi PNG ikonice (192x192 i 512x512)
- [ ] Napravi maskable verzije (ako trebaš adaptive icons)
- [ ] Testiraj build proces
- [ ] Testiraj offline funkcionisanje
- [ ] Testiraj install prompt
- [ ] Validuj manifest.json sa https://www.pwabuilder.com/

---

Sve je spremno! Samo dodaj ikonice i PWA će biti u potpunosti funkcionalan! 🚀
