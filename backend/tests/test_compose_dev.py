"""Compose de desenvolvimento: banco e Adminer só na própria máquina (issue #43)."""
import pathlib
import re

RAIZ = pathlib.Path(__file__).resolve().parents[2]


def test_regressao_compose_de_dev_publicava_banco_e_adminer_na_rede():
    # "5000:5432" e "8080:8080" sem IP publicam em 0.0.0.0. Com as senhas de dev no repositório público, qualquer
    # pessoa no mesmo Wi-Fi abria o Adminer e lia/escrevia todas as tabelas. Só a própria máquina precisa deles.
    compose = (RAIZ / "backend" / "docker-compose.yml").read_text()
    publicadas = re.findall(r'^\s*-\s*"([\d.:]+:\d+)"', compose, flags=re.M)
    assert publicadas, "o teste deveria achar as portas publicadas"
    assert all(p.startswith("127.0.0.1:") for p in publicadas), publicadas
