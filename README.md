# Convie

Prosty konwerter i kompresor zdjęć w stylu retro okienka. **Wszystko dzieje się w Twojej przeglądarce – żadne zdjęcie nie jest nigdzie wysyłane.** Po pierwszym wczytaniu działa offline.

- Wejście: JPG, PNG, WebP, GIF (1. klatka), BMP, HEIC/HEIF, TIFF, RAW (DNG, CR3 i inne)
- Wyjście: JPG, WebP, PNG
- Suwak jakości, dłuższy bok, „max waga pliku”, presety, opcjonalne zachowanie EXIF
- Do 9 plików – pobierane osobno, od 10 – jeden ZIP

## Uruchomienie na swoim komputerze (opcjonalnie)

```bash
npm install      # pobiera biblioteki
npm run dev      # tryb roboczy, adres pokaże się w terminalu
npm run build    # buduje gotową stronę do folderu dist/
```

---

## Publikacja na GitHub Pages – krok po kroku (dla początkujących)

Po każdym wysłaniu zmian na gałąź `main` GitHub **sam** zbuduje i opublikuje aplikację (robi to plik `.github/workflows/deploy.yml`).

### 0. Czego potrzebujesz
- Konta na [github.com](https://github.com) (darmowe).
- Gita na Macu. Sprawdź w Terminalu: `git --version`. Jeśli go nie ma, Mac sam zaproponuje instalację narzędzi – zgódź się.

### 1. Załóż puste repozytorium na GitHubie
Repozytorium to „folder projektu” przechowywany na GitHubie.
1. Zaloguj się na github.com → plus (+) w prawym górnym rogu → **New repository**.
2. **Repository name:** np. `convie`. 
3. Wybierz **Public** (darmowe Pages działają w ten sposób; kod będzie widoczny, ale Twoje zdjęcia nigdy tam nie trafiają).
4. **Nie** zaznaczaj „Add a README”, „.gitignore” ani licencji – ma być puste.
5. Kliknij **Create repository**. Zostaw otwartą stronę z instrukcją – przyda się adres repozytorium, np. `https://github.com/TWOJA-NAZWA/convie.git`.

### 2. Wyślij kod z komputera
Otwórz Terminal i wejdź do folderu projektu:

```bash
cd "/Users/ewaprzedpelska/Documents/Ewa hakerka/Convi"
```
*`cd` = „przejdź do folderu”.*

```bash
git init -b main
```
*Zamienia ten folder w repozytorium Gita (od teraz git śledzi zmiany plików). `-b main` nazywa główną gałąź „main”.*

```bash
git add .
```
*„Dodaj wszystko do następnej paczki zmian”. Pliki z `.gitignore` (np. `node_modules`, `dist`) są pomijane.*

```bash
git commit -m "Pierwsza wersja Convie"
```
*Zapisuje paczkę zmian w historii („commit” = punkt zapisu z opisem).*

Jeśli git poprosi o imię i e-mail, wpisz (raz na zawsze):
```bash
git config --global user.name "Twoje Imię"
```
```bash
git config --global user.email "twoj@email.pl"
```
…i powtórz `git commit`.

```bash
git remote add origin https://github.com/TWOJA-NAZWA/convie.git
```
*Mówi gitowi, gdzie jest Twoje repozytorium na GitHubie (`origin` to tylko nazwa tego adresu). Wstaw swój adres z kroku 1.*

```bash
git push -u origin main
```
*Wysyła („push”) Twój zapis na GitHub. Przy pierwszym razie GitHub poprosi o zalogowanie – hasła do konta już nie przyjmuje w terminalu; użyj okna logowania przeglądarki albo „Personal access token” (GitHub → Settings → Developer settings → Tokens). Najprościej: zainstaluj GitHub Desktop albo `brew install gh` i wpisz `gh auth login`.*

### 3. Włącz GitHub Pages
1. Na stronie repozytorium: **Settings** (zakładka u góry) → **Pages** (menu po lewej).
2. W polu **Source** wybierz **GitHub Actions**. (To ważne – nie „Deploy from a branch”.)
3. Wejdź w zakładkę **Actions**. Zobaczysz uruchomioną publikację „Publikacja na GitHub Pages” (żółta kropka = trwa, zielony ptaszek = gotowe, zwykle ok. 1–2 minuty). Jeśli nic nie ruszyło, kliknij ją i **Run workflow**.
4. Gdy będzie zielono, adres aplikacji to:
   `https://TWOJA-NAZWA.github.io/convie/`
   (widać go też w Settings → Pages).

### 4. Dodaj do Docka (Safari)
1. Otwórz adres aplikacji w **Safari** i poczekaj chwilę – aplikacja przy pierwszym wejściu **raz sama się odświeży** (to normalne, włącza tryb offline i dekoder RAW).
2. Menu **Plik → Dodaj do Docka…** (macOS Sonoma lub nowszy).
3. Zostaw nazwę „Convie” i kliknij **Dodaj**. Ikona okienka pojawi się w Docku.
4. Działanie offline sprawdzisz tak: otwórz aplikację z Docka, wyłącz Wi‑Fi, wrzuć zdjęcie.

### 4b. Ikona na iPhonie (jak aplikacja)
1. Otwórz adres w **Safari** (nie w Chrome – tylko Safari umie to na iPhonie).
2. Stuknij **Udostępnij** (kwadrat ze strzałką w górę) → **Dodaj do ekranu początkowego** → **Dodaj**.
3. Ikona Convie pojawi się na ekranie głównym i uruchamia się bez paska przeglądarki.

### 4c. Zapis zdjęć do galerii na iPhonie
Strona nie może sama zapisać do aplikacji Zdjęcia, ale na iPhonie Convie robi to przez arkusz udostępniania:
1. Wrzuć zdjęcia i stuknij **Konwertuj**.
2. Gdy pojawi się różowy pasek, stuknij **Zapisz w Zdjęciach**.
3. W oknie, które się otworzy, wybierz **Zapisz obraz** (przy kilku zdjęciach: **Zapisz X obrazów**). Trafią do galerii.
Jeśli wolisz pliki w „Pobranych”, stuknij **Pobierz jako pliki**.

### 5. Aktualizacje w przyszłości
Gdy coś zmienisz w kodzie:
```bash
git add .
git commit -m "Opis zmiany"
git push
```
Po minucie–dwóch nowa wersja jest online. Aplikacja z Docka odświeży się przy kolejnym uruchomieniu (czasem po zamknięciu i ponownym otwarciu).

### Gdy coś nie działa
- **Strona 404**: sprawdź, czy w Settings → Pages jako Source jest „GitHub Actions” i czy w zakładce Actions jest zielony ptaszek.
- **Czerwony krzyżyk w Actions**: kliknij go i przeczytaj, który krok się nie udał; wklej mi treść błędu.
- **Brak internetu przy pierwszym uruchomieniu**: potrzebny jest, aby aplikacja zapisała się offline.

---

## Ograniczenia
- **RAW**: DNG działa pełnym dekoderem (LibRaw w wasm). CR3 z Canona R6 dekoder może nie obsłużyć – wtedy użyty zostanie osadzony w pliku podgląd JPG, a przy zdjęciu pojawi się znaczek „podgląd z pliku RAW”.
- **EXIF**: dla JPG→JPG kopiowany jest pełny EXIF (bez miniatury i MakerNote). Dla HEIC/TIFF/RAW → JPG przenoszone są podstawowe pola (aparat, data, ekspozycja, ISO, obiektyw, GPS). WebP i PNG: metadane zawsze usuwane.
- **Kolory**: wynik jest w sRGB. Zdjęcia z profilem Adobe RGB / Display P3 są przeliczane przez przeglądarkę.
- **Safari** nie zapisuje WebP natywnie – aplikacja używa wtedy małego kodera wasm (ładowany dopiero, gdy wybierzesz WebP).
- Wielokrotne pobieranie plików (poniżej 10) może w Safari wymagać zgody „Zezwól na pobieranie”.
- Bardzo duże serie (setki zdjęć) mogą zużywać dużo pamięci – aplikacja przetwarza po 2 pliki naraz.
