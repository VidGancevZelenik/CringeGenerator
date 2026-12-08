FROM python:3.12-slim

ENV PORT=5000 \
    PYTHONUNBUFFERED=1

WORKDIR /app

# Pisava za tekst na memih
RUN apt-get update \
    && apt-get install -y --no-install-recommends fonts-dejavu-core fonts-dejavu-extra \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

EXPOSE 5000

CMD ["python", "app.py"]
