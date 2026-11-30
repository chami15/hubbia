# Imagem do backend para a VPS (docs/deploy-vps.md). Uma imagem só; cada testador é um container dela com o próprio
# .env (banco, AGENTES_ATIVOS, CORS_ORIGINS, chave da OpenAI). Local continua sendo o .venv + uvicorn --reload.
FROM python:3.13-slim

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app

# dependências primeiro: mudar código não reinstala tudo
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

EXPOSE 8000
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
