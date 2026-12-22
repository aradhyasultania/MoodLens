FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app

COPY requirements.txt .
RUN pip install -r requirements.txt

COPY moodlens_simplified.py .
COPY src ./src
COPY content ./content
COPY templates ./templates
COPY public ./public

RUN useradd --create-home appuser
USER appuser

ENV PORT=8000
EXPOSE 8000

CMD exec gunicorn moodlens_simplified:app --bind 0.0.0.0:${PORT} --workers 2 --threads 4 --timeout 60 --access-logfile -
