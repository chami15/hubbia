// Issue #44: a aba do navegador dizia "frontend" e a página se declarava em inglês (lang="en"), então o leitor de tela
// lia o português com pronúncia inglesa e o tradutor do navegador oferecia "traduzir do inglês". O testador via isso.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const html = readFileSync(resolve(__dirname, '../../../index.html'), 'utf-8')

describe('regressão: página se apresentava como "frontend" em inglês', () => {
  it('título é hubbia', () => {
    expect(html).toMatch(/<title>hubbia<\/title>/)
  })
  it('idioma é português do Brasil', () => {
    expect(html).toMatch(/<html lang="pt-BR">/)
  })
})
