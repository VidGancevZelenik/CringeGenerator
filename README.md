# Meme Generator

Spletna aplikacija za ustvarjanje memov. Uporabnik naloži sliko (ali jo posname s kamero), izbere obliko (črta zgoraj, črta spodaj, obe črti ali brez črt), vpiše tekst neposredno na predogled slike, izbere barve črt in teksta, aplikacija pa v brskalniku prikaže novo sliko. Aplikacija teče v Docker kontejnerju.

## Tehnologije

- Python 3.12
- Flask (spletno ogrodje)
- Pillow (obdelava slik)
- Docker

## Kako deluje

1. **Prejem datoteke**: brskalnik pošlje sliko, obliko, besedili in barve strežniku (`POST /generate`).
2. **Obdelava**: Pillow odpre sliko, popravi rotacijo, jo po potrebi pomanjša, po izbiri doda pobarvani črti (zgoraj/spodaj) in vanju ali na sliko nariše tekst. Velikost pisave se prilagodi prostoru.
3. **Vrnitev slike**: strežnik vrne PNG, ki ga stran prikaže pod obrazcem z gumbom za prenos.

## Zagon z Dockerjem

```bash
docker build -t meme-generator .
docker run -p 5000:5000 meme-generator
```

Nato odprite http://localhost:5000.

Preverjanje, da kontejner teče:

```bash
docker ps
```

### Zagon z docker compose

```bash
docker compose up --build
```

## Struktura projekta

```
app.py                 Flask aplikacija (poti, obrazec)
memegen.py             obdelava slike s Pillow
templates/index.html   spletna stran
static/                CSS in JavaScript (predogled, izbira barv, kamera)
requirements.txt       Python odvisnosti
Dockerfile             definicija slike
docker-compose.yml     zagon z docker compose
.github/workflows/     GitHub Actions: docker build ob pushu
```

## Opombe

- Kamera v brskalniku deluje na `localhost` (ali preko HTTPS).
- Največja velikost slike je 10 MB.
