"""Scripts do deploy (deploy/*.sh) rodados de verdade, com `docker` FALSO no PATH (o CI não tem Docker nem a VPS).

O que se prova, para a VPS que já tem Traefik + n8n + acervo:
  * o compose do testador sai com as labels certas do Traefik (host, websecure, letsencrypt, basic auth com o "$"
    do hash escapado como "$$", rede hubbia) e SEM nenhuma porta publicada;
  * nenhum comando toca os projetos traefik, n8n-a9qd ou acervo;
  * sem Traefik de pé, o script para antes de criar qualquer coisa;
  * orçamento por testador: 0.40 por padrão, outro por argumento;
  * banco e usuário próprios, .env com permissão 600;
  * metricas.sh / feedbacks.sh passam por todos os testadores; backup guarda 7 dias (política de privacidade).
O que NÃO se prova aqui: Docker, Traefik, certificado e DNS de verdade (só na VPS).
"""
import os
import pathlib
import re
import stat
import subprocess

import pytest

RAIZ = pathlib.Path(__file__).resolve().parents[2]
DEPLOY = RAIZ / "deploy"

DOCKER_FALSO = r'''#!/usr/bin/env bash
echo "docker $*" >> "$FALSO_LOG"
case "$1" in
  ps)
    if [ -z "${FALSO_SEM_TRAEFIK:-}" ]; then echo "traefik  Up 3 days"; fi
    echo "n8n-a9qd-n8n-1  Up 3 days"; echo "hubbia-db  Up 1 day (healthy)"; exit 0 ;;
  network) exit 0 ;;
  inspect) echo healthy; exit 0 ;;
  exec)
    if [[ "$*" == *"SELECT 1 FROM pg_database"* ]]; then [ -n "${FALSO_BANCO_EXISTE:-}" ] && echo 1; exit 0; fi
    if [[ "$*" == *scripts.metricas* ]]; then echo "linha-metricas-$2"; exit 0; fi
    if [[ "$*" == *scripts.feedbacks* ]]; then echo "linha-feedbacks-$2"; exit 0; fi
    if [[ "$*" == *"pg_restore"* ]]; then [ -n "${FALSO_RESTORE_FALHA:-}" ] && exit 1; cat >/dev/null; exit 0; fi
    if [[ "$*" == *"pg_dump"* ]]; then [ -n "${FALSO_DUMP_FALHA:-}" ] && exit 1; echo "DUMP"; exit 0; fi
    if [[ "$*" == *"information_schema.tables"* ]]; then [ -z "${FALSO_RESTAURO_VAZIO:-}" ] && echo 27; exit 0; fi
    if [[ "$*" == *"SELECT datname"* ]]; then echo "hubbia_ana"; exit 0; fi
    exit 0 ;;
  run)
    if [[ "$*" == *htpasswd* ]]; then
      echo 'ana:$2y$05$abcdefghij/klmnopqrstu'
      # o htpasswd de verdade escreve uma linha em branco depois do hash (ver test_regressao_senha_com_linha_extra_...)
      if [ -n "${FALSO_HTPASSWD_LINHA_EXTRA:-}" ]; then sleep 0.3; echo ''; fi
      exit 0
    fi
    if [[ "$*" == *node:22-slim* ]]; then
      for a in "$@"; do case "$a" in *:/saida) d="${a%:/saida}"; mkdir -p "$d"; touch "$d/index.html";; esac; done
    fi
    exit 0 ;;
  *) exit 0 ;;
esac
'''


@pytest.fixture
def ambiente(tmp_path):
    bin_ = tmp_path / "bin"
    bin_.mkdir()
    docker = bin_ / "docker"
    docker.write_text(DOCKER_FALSO)
    docker.chmod(0o755)
    env_chefe = tmp_path / "deploy.env"
    env_chefe.write_text("POSTGRES_PASSWORD=abc\nDOMINIO=hubbia.ia.br\nOPENAI_API_KEY=sk-falsa\nORCAMENTO_DIARIO_USD=0.40\n")
    log = tmp_path / "docker.log"
    env = {
        **os.environ,
        "PATH": f"{bin_}:{os.environ['PATH']}",
        "FALSO_LOG": str(log),
        "HUBBIA_DADOS": str(tmp_path / "testadores"),
        "HUBBIA_BUILD": str(tmp_path / "build"),
        "HUBBIA_ENV": str(env_chefe),
    }

    def rodar(script: str, *args: str, **extra) -> subprocess.CompletedProcess:
        return subprocess.run(["bash", str(DEPLOY / script), *args], env={**env, **extra}, capture_output=True, text=True, timeout=60)

    return SimpleNamespace(rodar=rodar, log=log, dados=tmp_path / "testadores", build=tmp_path / "build", tmp=tmp_path)


class SimpleNamespace:  # evita importar types só por isto
    def __init__(self, **kw):
        self.__dict__.update(kw)


def _comandos(log: pathlib.Path) -> list[str]:
    return log.read_text().splitlines() if log.exists() else []


_MEXE_EM_PROJETO_ALHEIO = re.compile(r"\b(stop|rm|restart|kill|down|up|recreate|pause|update|-p)\b.*\b(traefik|n8n|acervo)\b")


class TestCriarTestador:
    def test_compose_com_labels_do_traefik_e_sem_porta(self, ambiente):
        r = ambiente.rodar("criar-testador.sh", "ana")
        assert r.returncode == 0, r.stderr
        compose = (ambiente.dados / "ana" / "docker-compose.yml").read_text()
        for label in [
            "traefik.enable=true",
            "traefik.docker.network=hubbia",
            "traefik.http.routers.hubbia-ana.rule=Host(`ana.hubbia.ia.br`)",
            "traefik.http.routers.hubbia-ana.entrypoints=websecure",
            "traefik.http.routers.hubbia-ana.tls.certresolver=letsencrypt",
            "traefik.http.routers.hubbia-ana.middlewares=hubbia-ana-senha",
            "traefik.http.middlewares.hubbia-ana-senha.basicauth.users=ana:$$2y$$05$$abcdefghij/klmnopqrstu",
            "traefik.http.services.hubbia-ana.loadbalancer.server.port=80",
        ]:
            assert f"      - {label}\n" in compose, label
        # a api nunca é roteada; nenhuma porta publicada em lugar nenhum
        assert compose.count("traefik.enable=false") == 1
        assert "ports:" not in compose and "80:" not in compose and "443" not in compose
        assert "name: hubbia-ana" in compose and "external: true" in compose
        nginx = (ambiente.dados / "ana" / "nginx.conf").read_text()
        assert "proxy_pass http://hubbia-ana-api:8000/;" in nginx and "try_files $uri /index.html;" in nginx
        assert "senha:" in r.stdout and "https://ana.hubbia.ia.br" in r.stdout

    def test_nunca_toca_projetos_alheios(self, ambiente):
        ambiente.rodar("criar-testador.sh", "ana")
        cmds = _comandos(ambiente.log)
        assert cmds, "o docker falso não foi chamado"
        for c in cmds:
            assert not _MEXE_EM_PROJETO_ALHEIO.search(c), c
        assert any("compose -p hubbia-ana" in c and " up -d" in c for c in cmds)
        assert sum(c.startswith("docker ps") for c in cmds) >= 2  # confere antes e depois

    def test_sem_traefik_para_antes_de_criar_qualquer_coisa(self, ambiente):
        r = ambiente.rodar("criar-testador.sh", "ana", FALSO_SEM_TRAEFIK="1")
        assert r.returncode != 0 and "Traefik" in r.stderr
        assert not any("CREATE" in c or "compose" in c or "build" in c for c in _comandos(ambiente.log))
        assert not (ambiente.dados / "ana").exists()

    def test_banco_e_usuario_proprios_e_env_protegido(self, ambiente):
        ambiente.rodar("criar-testador.sh", "joao-2")
        criar = next(c for c in _comandos(ambiente.log) if "CREATE ROLE" in c)
        assert 'CREATE ROLE "hubbia_joao_2" LOGIN' in criar and 'CREATE DATABASE "hubbia_joao_2" OWNER "hubbia_joao_2"' in criar
        assert 'REVOKE CONNECT ON DATABASE "hubbia_joao_2" FROM PUBLIC' in criar
        env = ambiente.dados / "joao-2" / "backend.env"
        texto = env.read_text()
        assert "DATABASE_URL=postgresql://hubbia_joao_2:" in texto and "@hubbia-db:5432/hubbia_joao_2" in texto
        assert "AGENTES_ATIVOS=pauta" in texto and "CORS_ORIGINS=https://joao-2.hubbia.ia.br" in texto
        assert stat.S_IMODE(env.stat().st_mode) == 0o600
        assert "POSTGRES_PASSWORD" not in texto and ":abc@" not in texto  # nunca a senha do superusuário

    def test_regressao_senha_com_linha_extra_derrubava_o_script(self, ambiente):
        # Na VPS (28/12), o `htpasswd -nbB` escreve o hash E uma linha em branco. O script lia com `| head -n1`: o head
        # fechava o cano, o docker levava "broken pipe" na segunda linha e, com `set -o pipefail`, o testador morria no
        # passo 5, com banco e build já criados. O docker falso só escrevia uma linha, por isso os testes não pegavam.
        r = ambiente.rodar("criar-testador.sh", "ana", FALSO_HTPASSWD_LINHA_EXTRA="1")
        assert r.returncode == 0, r.stdout + r.stderr
        compose = (ambiente.dados / "ana" / "docker-compose.yml").read_text()
        assert "basicauth.users=ana:$$2y$$05$$abcdefghij/klmnopqrstu" in compose

    def test_orcamento_padrao_e_por_argumento(self, ambiente):
        ambiente.rodar("criar-testador.sh", "ana")
        ambiente.rodar("criar-testador.sh", "bia", "--orcamento", "0.25")
        assert "ORCAMENTO_DIARIO_USD=0.40" in (ambiente.dados / "ana" / "backend.env").read_text()
        assert "ORCAMENTO_DIARIO_USD=0.25" in (ambiente.dados / "bia" / "backend.env").read_text()
        r = ambiente.rodar("criar-testador.sh", "cris", "--orcamento", "0,25")
        assert r.returncode != 0 and "orçamento inválido" in r.stderr

    def test_frontend_um_build_so_com_api_no_mesmo_endereco(self, ambiente):
        ambiente.rodar("criar-testador.sh", "ana")
        ambiente.rodar("criar-testador.sh", "bia")
        builds = [c for c in _comandos(ambiente.log) if "node:22-slim" in c]
        assert len(builds) == 1  # o segundo testador reaproveita
        assert "VITE_API_URL=/api" in builds[0] and "VITE_URL_PRIVACIDADE=https://hubbia.ia.br/privacidade" in builds[0]

    @pytest.mark.parametrize("nome, trecho", [("Ana", "nome inválido"), ("www", "reservado"), ("traefik", "reservado")])
    def test_nome_recusado(self, ambiente, nome, trecho):
        r = ambiente.rodar("criar-testador.sh", nome)
        assert r.returncode != 0 and trecho in r.stderr
        assert not any("CREATE" in c for c in _comandos(ambiente.log))

    def test_repetido_recusado(self, ambiente):
        ambiente.rodar("criar-testador.sh", "ana")
        r = ambiente.rodar("criar-testador.sh", "ana")
        assert r.returncode != 0 and "já existe" in r.stderr
        r = ambiente.rodar("criar-testador.sh", "bia", FALSO_BANCO_EXISTE="1")
        assert r.returncode != 0 and "já existe" in r.stderr


class TestOutrosScripts:
    def test_metricas_e_feedbacks_de_todos(self, ambiente):
        ambiente.rodar("criar-testador.sh", "ana")
        ambiente.rodar("criar-testador.sh", "bia")
        r = ambiente.rodar("metricas.sh")
        assert r.returncode == 0 and "linha-metricas-hubbia-ana-api" in r.stdout and "linha-metricas-hubbia-bia-api" in r.stdout
        cmds = [c for c in _comandos(ambiente.log) if "scripts.metricas" in c]
        assert len(cmds) == 2 and sum("--cabecalho" in c for c in cmds) == 1
        ambiente.rodar("feedbacks.sh", "--marcar")
        fb = [c for c in _comandos(ambiente.log) if "scripts.feedbacks" in c]
        assert len(fb) == 2 and all("--marcar" in c for c in fb)

    def test_atualizar_so_mexe_no_hubbia(self, ambiente):
        ambiente.rodar("criar-testador.sh", "ana")
        r = ambiente.rodar("atualizar.sh")
        assert r.returncode == 0, r.stderr
        cmds = _comandos(ambiente.log)
        assert any("compose -p hubbia-ana" in c and "scripts.migrate" in c for c in cmds)
        for c in cmds:
            assert not _MEXE_EM_PROJETO_ALHEIO.search(c), c

    def test_atualizar_compila_o_site_com_a_politica_e_recria_so_o_hubbia_site(self, ambiente):
        r = ambiente.rodar("atualizar.sh")
        assert r.returncode == 0, r.stderr
        cmds = _comandos(ambiente.log)
        assert any("node:22-slim" in c and "/site:/app" in c for c in cmds)
        site = ambiente.build / "site"
        assert (site / "index.html").exists()
        assert (site / "privacidade.html").exists() and (site / "privacy.html").exists()  # gerar.py rodou no build
        assert any("site/docker-compose.yml up -d --force-recreate" in c for c in cmds)
        assert not (ambiente.build / "site.novo").exists()

    def test_atualizar_so_mexe_na_api_publica_se_ela_existe(self, ambiente):
        publico = ambiente.tmp / "publico"
        publico.mkdir()
        ambiente.rodar("atualizar.sh", HUBBIA_PUBLICO=str(publico))
        assert not any("hubbia-publico" in c for c in _comandos(ambiente.log))
        (publico / "backend.env").write_text("MODO_PUBLICO=true\n")
        r = ambiente.rodar("atualizar.sh", HUBBIA_PUBLICO=str(publico))
        assert r.returncode == 0, r.stderr
        cmds = _comandos(ambiente.log)
        assert any("compose -p hubbia-publico" in c and "scripts.migrate" in c for c in cmds)
        assert any("compose -p hubbia-publico" in c and "--force-recreate api" in c for c in cmds)

    def test_backup_guarda_no_maximo_7_dias(self, ambiente):
        r = ambiente.rodar("backup.sh", DESTINO=str(ambiente.tmp / "bkp"))
        assert r.returncode == 0, r.stderr
        texto = (DEPLOY / "backup.sh").read_text()
        assert 'DIAS="${DIAS:-7}"' in texto and '-mtime +"$((DIAS - 1))"' in texto

    def test_backup_testa_a_restauracao_em_banco_descartavel(self, ambiente):
        # #26: o dump nunca era restaurado; backup que não restaura só se descobre no dia em que precisa.
        r = ambiente.rodar("backup.sh", DESTINO=str(ambiente.tmp / "bkp"))
        assert r.returncode == 0, r.stdout + r.stderr
        cmds = "\n".join(_comandos(ambiente.log))
        assert "pg_restore" in cmds and "restauro_teste" in cmds
        assert re.search(r"DROP DATABASE IF EXISTS \"?restauro_teste", cmds)
        # o banco descartável nunca pode cair no padrão hubbia_* (backup, métricas e atualizar passam por esse padrão)
        assert "hubbia_restauro" not in cmds
        assert "restauração ok" in r.stdout
        assert not (ambiente.tmp / "bkp" / "FALHOU").exists()

    def test_pg_restore_que_quebra_tambem_deixa_o_aviso(self, ambiente):
        r = ambiente.rodar("backup.sh", DESTINO=str(ambiente.tmp / "bkp"), FALSO_RESTORE_FALHA="1")
        assert r.returncode != 0 and (ambiente.tmp / "bkp" / "FALHOU").exists()

    def test_restauracao_vazia_vira_falha_visivel(self, ambiente):
        r = ambiente.rodar("backup.sh", DESTINO=str(ambiente.tmp / "bkp"), FALSO_RESTAURO_VAZIO="1")
        assert r.returncode != 0
        assert (ambiente.tmp / "bkp" / "FALHOU").exists()

    def test_falha_do_dump_deixa_aviso_que_as_metricas_mostram(self, ambiente):
        # #26: falha do cron só aparecia numa linha de log que ninguém abre. Agora fica o arquivo FALHOU, e o
        # metricas.sh/feedbacks.sh (o que o chefe roda) avisam em destaque.
        r = ambiente.rodar("backup.sh", DESTINO=str(ambiente.tmp / "bkp"), FALSO_DUMP_FALHA="1")
        assert r.returncode != 0 and (ambiente.tmp / "bkp" / "FALHOU").exists()
        criado = ambiente.rodar("criar-testador.sh", "ana")
        assert criado.returncode == 0, criado.stderr
        for script in ["metricas.sh", "feedbacks.sh"]:
            m = ambiente.rodar(script, DESTINO=str(ambiente.tmp / "bkp"))
            assert "BACKUP FALHOU" in m.stderr, script
        ok = ambiente.rodar("backup.sh", DESTINO=str(ambiente.tmp / "bkp"))
        assert ok.returncode == 0 and not (ambiente.tmp / "bkp" / "FALHOU").exists()

    def test_copia_fora_da_vps_espelha_os_mesmos_7_dias(self, ambiente):
        # #26: a cópia externa usa `rclone sync` (espelho): o que sai daqui por ter mais de 7 dias sai de lá também,
        # senão a cópia de fora descumpriria a política. Sem BACKUP_REMOTO, avisa que não há cópia externa.
        bin_ = ambiente.tmp / "bin"
        (bin_ / "rclone").write_text('#!/usr/bin/env bash\necho "rclone $*" >> "$FALSO_LOG"\n')
        (bin_ / "rclone").chmod(0o755)
        sem = ambiente.rodar("backup.sh", DESTINO=str(ambiente.tmp / "bkp"))
        assert "sem cópia fora da VPS" in sem.stdout
        com = ambiente.rodar("backup.sh", DESTINO=str(ambiente.tmp / "bkp"), BACKUP_REMOTO="remoto:hubbia")
        assert com.returncode == 0, com.stderr
        assert any(c.startswith("rclone sync") and "remoto:hubbia" in c for c in _comandos(ambiente.log))
        assert not any(c.startswith("rclone copy") for c in _comandos(ambiente.log))

    def test_composes_fixos_sem_porta_publicada(self):
        for arq in [DEPLOY / "docker-compose.yml", DEPLOY / "site" / "docker-compose.yml", DEPLOY / "publico" / "docker-compose.yml"]:
            texto = arq.read_text()
            assert "ports:" not in texto, arq
            assert re.search(r"^name: hubbia-", texto, re.M), arq  # nunca o nome da pasta como projeto
        site = (DEPLOY / "site" / "docker-compose.yml").read_text()
        assert "basicauth" not in site  # a política é pública
        assert "Host(`hubbia.ia.br`)" in site and "tls.certresolver=letsencrypt" in site

    def test_shellcheck_limpo_se_disponivel(self):
        import shutil
        sc = shutil.which("shellcheck")
        if not sc:
            pytest.skip("shellcheck não instalado aqui")
        r = subprocess.run([sc, *map(str, DEPLOY.glob("*.sh"))], capture_output=True, text=True)
        assert r.returncode == 0, r.stdout


class TestApiPublica:
    def _rodar(self, ambiente, **extra):
        pasta = ambiente.tmp / "publico"
        pasta.mkdir(exist_ok=True)
        (pasta / "docker-compose.yml").write_text((DEPLOY / "publico" / "docker-compose.yml").read_text())
        return ambiente.rodar("criar-publico.sh", HUBBIA_PUBLICO=str(pasta), **extra), pasta

    def test_banco_proprio_env_protegido_e_modo_publico(self, ambiente):
        r, pasta = self._rodar(ambiente)
        assert r.returncode == 0, r.stdout + r.stderr
        env = (pasta / "backend.env").read_text()
        assert stat.S_IMODE((pasta / "backend.env").stat().st_mode) == 0o600
        assert "MODO_PUBLICO=true" in env and "AGENTES_ATIVOS=pauta" in env and "ORCAMENTO_DIARIO_USD=0.30" in env
        assert "@hubbia-db:5432/hubbia_publico" in env
        assert re.search(r"^PUBLICO_SEGREDO=[0-9a-f]{64}$", env, re.M)  # segredo novo, nunca vazio
        cmds = "\n".join(_comandos(ambiente.log))
        assert 'CREATE DATABASE "hubbia_publico" OWNER "hubbia_publico"' in cmds
        assert "seed --vazio" in cmds
        for c in _comandos(ambiente.log):
            assert not _MEXE_EM_PROJETO_ALHEIO.search(c), c

    def test_segunda_vez_nao_muda_nada(self, ambiente):
        self._rodar(ambiente)
        antes = len(_comandos(ambiente.log))
        r, _ = self._rodar(ambiente)
        assert r.returncode != 0 and "já foi criada" in r.stderr
        assert not any("CREATE" in c for c in _comandos(ambiente.log)[antes:])

    def test_sem_traefik_para_antes_de_criar(self, ambiente):
        r, pasta = self._rodar(ambiente, FALSO_SEM_TRAEFIK="1")
        assert r.returncode != 0 and not (pasta / "backend.env").exists()
        assert not any("CREATE" in c for c in _comandos(ambiente.log))

    def test_nginx_do_site_repassa_o_ip_do_visitante_sem_o_do_traefik(self):
        # $proxy_add_x_forwarded_for poria o IP do Traefik no fim; o backend lê o último valor e veria todo mundo
        # como um visitante só (o limite de 3 testes por dia valeria para o site inteiro).
        conf = (DEPLOY / "site" / "nginx.conf").read_text()
        assert "proxy_set_header X-Forwarded-For $http_x_forwarded_for;" in conf
        assert "X-Forwarded-For $proxy_add_x_forwarded_for" not in conf
        assert "hubbia-publico-api:8000" in conf

    def test_nginx_freia_rajada_por_visitante_antes_do_backend(self):
        # Chave pelo último X-Forwarded-For: com $remote_addr (o Traefik) o freio valeria para o site inteiro, e com o
        # primeiro valor o atacante escolheria a própria chave mandando um cabeçalho falso.
        conf = (DEPLOY / "site" / "nginx.conf").read_text()
        assert "limit_req_zone $ip_visitante" in conf and "limit_req zone=publico" in conf
        assert "limit_req_status 429;" in conf
        assert '"~(?<ultimo>[^,\\s]+)\\s*$" $ultimo;' in conf


def test_regressao_compose_de_dev_publicava_banco_e_adminer_na_rede():
    # #43: "5000:5432" e "8080:8080" sem IP publicam em 0.0.0.0. Com as senhas de dev no repositório público, qualquer
    # pessoa no mesmo Wi-Fi abria o Adminer e lia/escrevia todas as tabelas. Só a própria máquina precisa deles.
    compose = (RAIZ / "backend" / "docker-compose.yml").read_text()
    portas = re.findall(r'^\s*-\s*"([^"]+)"', compose.split("volumes:")[0] + compose.split("adminer:")[1], flags=re.M)
    publicadas = [p for p in portas if p.count(":") >= 1 and p.split(":")[-1].isdigit()]
    assert publicadas, "o teste deveria achar as portas publicadas"
    assert all(p.startswith("127.0.0.1:") for p in publicadas), publicadas
