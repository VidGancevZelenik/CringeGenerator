# Meme Generator

Spletna aplikacija za ustvarjanje memov. Uporabnik naloži sliko (ali jo posname s kamero), vpiše zgornji in spodnji tekst, aplikacija pa v brskalniku prikaže novo sliko z napisanim tekstom. Aplikacija teče v Docker kontejnerju.

## Tehnologije

- Python 3.12
- Flask (spletno ogrodje)
- Pillow (obdelava slik)
- Docker

## Kako deluje

1. **Prejem datoteke**: HTML obrazec pošlje sliko in besedili strežniku (`POST /generate`).
2. **Obdelava**: Pillow odpre sliko, popravi rotacijo, jo po potrebi pomanjša, nato nariše zgornji in spodnji tekst (bela pisava s črnim robom, velikost se prilagodi širini slike).
3. **Vrnitev slike**: nastali meme se kodira kot PNG in prikaže na strani, z gumbom za prenos.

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
templates/index.html   spletni vmesnik
requirements.txt       Python odvisnosti
Dockerfile             definicija slike
docker-compose.yml     zagon z docker compose
.github/workflows/     GitHub Actions: docker build ob pushu
```

## Opombe

- Kamera v brskalniku deluje na `localhost` (ali preko HTTPS).
- Največja velikost slike je 10 MB.
