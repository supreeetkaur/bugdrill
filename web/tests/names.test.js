import assert from 'node:assert/strict'
import { test } from 'node:test'
import { endingOf, guessLanguage, languageOf } from '../src/names.js'

const CODE = {
  python: 'def f(a):\n    return a\n\nprint(f(1))',
  java: 'package com.shop;\n\npublic class A {\n    public static void main(String[] args) {}\n}',
  go: 'package main\n\nfunc main() {\n\tfmt.Println(1)\n}',
  php: '<?php\nfunction f($a) { return $a; }\necho f(1);',
  ruby: 'def f(a)\n  a\nend\n\nputs f(1)',
  javascript: 'const f = (a) => a\nconsole.log(f(1))',
  node: "const express = require('express')\nconst app = express()\napp.get('/', (req, res) => res.send('hi'))",
  react: 'export default function App() {\n  return <h1>Hi</h1>\n}',
  typescript: 'const f = (a: number) => a\nconsole.log(f(1))',
}

test('the words in the code tell the language', () => {
  for (const [language, code] of Object.entries(CODE)) assert.equal(guessLanguage(code), language)
  assert.equal(guessLanguage('a + b'), '')
})

test('every language has an ending for its files', () => {
  for (const language of Object.keys(CODE)) {
    const wanted = language === 'node' ? 'javascript' : language
    assert.equal(languageOf(`code.${endingOf(language)}`), wanted)
  }
})
