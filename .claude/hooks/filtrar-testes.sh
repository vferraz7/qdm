#!/usr/bin/env bash
# Hook PreToolUse (Bash) que reduz a saída de `pnpm test` às falhas e ao resumo.
#
# Modo hook (sem argumentos): lê o JSON do Claude Code no stdin. Se o comando
# for um `pnpm test` simples, devolve `updatedInput` com a saída ligada a este
# mesmo script em modo filtro. Qualquer outro comando passa intacto.
#
# Modo filtro (--filtrar): lê a saída do vitest/turbo e imprime só o que importa.
#
# Saída completa: prefixe o comando com QDM_TESTES_COMPLETO=1.

set -euo pipefail

SCRIPT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/$(basename "${BASH_SOURCE[0]}")"
MAX_LINHAS=200
LINHAS_CAUDA=60

modo_hook() {
  FILTRO="bash \"$SCRIPT\" --filtrar" node -e '
    let entrada = "";
    process.stdin.on("data", (d) => (entrada += d));
    process.stdin.on("end", () => {
      let comando;
      try {
        comando = JSON.parse(entrada).tool_input?.command;
      } catch {
        return;
      }
      if (typeof comando !== "string") return;
      if (comando.includes("QDM_TESTES_COMPLETO=1")) return;
      // Aceita um `cd <pasta> &&` no começo; fora isso, comandos compostos,
      // redirecionados ou já filtrados ficam como estão.
      const cd = /^\s*cd\s+("[^"]*"|\x27[^\x27]*\x27|[^\s"\x27|;&<>]+)\s*&&/.exec(comando);
      const resto = cd ? comando.slice(cd[0].length) : comando;
      if (/[|;&<>`\n]|\$\(/.test(resto)) return;
      const ehTeste =
        /^\s*pnpm(\s+(--filter[= ]\S+|-F\s*\S+|-r|--recursive|-w|--workspace-root))*\s+test(\s|$)/;
      if (!ehTeste.test(resto)) return;
      const prefixo = cd ? `${cd[0].trim()} ` : "";
      const novo = `set -o pipefail; ${prefixo}${resto.trim()} 2>&1 | ${process.env.FILTRO}`;
      process.stdout.write(
        JSON.stringify({
          hookSpecificOutput: {
            hookEventName: "PreToolUse",
            updatedInput: { command: novo },
          },
        }),
      );
    });
  '
}

modo_filtro() {
  # Remove cores ANSI antes de analisar.
  sed -E $'s/\x1b\\[[0-9;]*[A-Za-z]//g' | awk -v max="$MAX_LINHAS" -v cauda="$LINHAS_CAUDA" '
    function guardar(linha) {
      if (linha == "" && ultima_vazia) return
      ultima_vazia = (linha == "")
      saida[++n] = linha
    }
    {
      linhas[NR] = $0
      # Turbo prefixa cada linha com "pacote:test: ".
      prefixo = ""
      corpo = $0
      if (match($0, /^[A-Za-z0-9@\/._-]+:test: ?/)) {
        prefixo = substr($0, 1, RLENGTH)
        corpo = substr($0, RLENGTH + 1)
      }
      chave = (prefixo == "" ? "_" : prefixo)

      # Seções de detalhe do vitest: Failed Tests, Failed Suites, Unhandled Errors.
      if (corpo ~ /⎯ (Failed Tests|Failed Suites|Unhandled Errors?) [0-9]* *⎯/) {
        em_secao[chave] = 1
        guardar("")
        guardar($0)
        next
      }
      if (corpo ~ /^ *Test Files /) em_secao[chave] = 0
      if (em_secao[chave]) {
        if (corpo ~ /^⎯/ && corpo !~ /[A-Za-z]/) next
        guardar(corpo == "" ? "" : $0)
        next
      }

      if (corpo ~ /^ *(Test Files|Tests) /) { achou_resumo = 1; guardar($0); next }
      if (corpo ~ /^ *(Tasks|Failed): /) { guardar($0); next }
      if (corpo ~ /ERROR|ERR_PNPM/) { guardar($0); next }
    }
    END {
      if (!achou_resumo) {
        # Sem resumo do vitest (erro de compilação, Docker fora do ar...): mostra a cauda.
        ini = NR - cauda + 1
        if (ini < 1) ini = 1
        if (ini > 1) print "[filtrar-testes] sem resumo do vitest; últimas " cauda " linhas:"
        for (i = ini; i <= NR; i++) print linhas[i]
        exit
      }
      while (n > 0 && saida[1] == "") { for (i = 1; i < n; i++) saida[i] = saida[i + 1]; n-- }
      limite = (n > max ? max : n)
      for (i = 1; i <= limite; i++) print saida[i]
      if (n > max) print "[filtrar-testes] saída truncada em " max " de " n " linhas; use QDM_TESTES_COMPLETO=1 para ver tudo."
    }
  '
}

case "${1:-}" in
  --filtrar) modo_filtro ;;
  *) modo_hook ;;
esac
