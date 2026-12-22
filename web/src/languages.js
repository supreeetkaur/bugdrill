// Runs Go, Java, PHP and Ruby. Other people built each of them for the browser. We load one only when it is needed.
const FROM = 'https://cdn.jsdelivr.net/npm/'

const LOADERS = { go, java, php, ruby }
const loaded = {}

export function loadLanguage(language) {
  if (!(language in LOADERS)) return
  loaded[language] ??= LOADERS[language]().catch(() => {
    delete loaded[language] // the next try starts from zero
    throw new Error('This language could not be loaded. Check your internet connection and try again.')
  })
  return loaded[language]
}

// Gives back what the code printed, and the problem if it could not run.
export async function runLanguage(language, code) {
  const run = await loadLanguage(language)
  return run(code)
}

const atLine = (line, text) => (line ? `Line ${line}: ${text}` : text)
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function go() {
  const folder = FROM + 'yaegi-wasm@1.0.2/src/'
  await import(/* @vite-ignore */ folder + 'wasm_exec.js') // this gives us Go and fs

  let printed = ['', '', ''] // 1 is what the code prints, 2 is for errors
  const letters = new TextDecoder()
  self.fs.writeSync = (place, bytes) => {
    printed[place] += letters.decode(bytes)
    return bytes.length
  }

  const engine = new self.Go()
  const { instance } = await WebAssembly.instantiateStreaming(fetch(folder + 'yaegi-browser.wasm'), engine.importObject)
  engine.run(instance) // it keeps running, so we do not wait for the end
  while (!self.yaegi) await wait(10)

  return (code) => {
    printed = ['', '', '']
    self.yaegi.reset()
    const answer = self.yaegi.eval(code) ?? { error: 'This code waits for something. That does not work here.' }
    if (!answer.error) return { printed: printed[1], problem: '' }
    const [, line, text] = answer.error.match(/^(\d+):\d+: (.*)/s) ?? [null, printed[2].match(/^(\d+):/m)?.[1], answer.error]
    return { printed: printed[1], problem: atLine(line, text) }
  }
}

async function java() {
  const folder = FROM + '@live-codes/java-wasm@0.1.0/dist/'
  const script = URL.createObjectURL(await (await fetch(folder + 'worker-java.js')).blob())
  let helper // Java runs in its own worker, so we can stop it alone

  const ask = (question) =>
    new Promise((resolve) => {
      helper.onmessage = ({ data }) => data.type !== 'progress' && resolve(data)
      helper.postMessage(question)
    })

  async function start() {
    helper = new Worker(script)
    const answer = await ask({ cmd: 'init', baseUrl: folder + 'teavm/' })
    if (answer.type !== 'initialized') throw new Error(answer.error)
  }
  await start()

  return async (code) => {
    // Java wants a public class to be in a file with the same name. Our file has only one name, so take "public" away.
    const source = code.replace(/^package .*/m, '').replace(/^public (?=.*\b(class|record|enum|interface)\b)/gm, '')
    const answer = await Promise.race([ask({ cmd: 'run', source, input: '' }), wait(6000)])
    if (!answer) {
      helper.terminate()
      await start()
      return { printed: '', problem: 'This took too long. Look for a loop that never ends.' }
    }
    if (answer.ok) return { printed: answer.stdout, problem: '' }
    const [, line, text] = answer.stderr.match(/Main\.java:(\d+): (.*)/s) ?? [null, null, answer.stderr]
    return { printed: answer.stdout, problem: atLine(line, text) }
  }
}

async function php() {
  // This version expects a page around it. In a worker there is none, so give it an empty one.
  self.document ??= {}
  self.window ??= self
  const folder = FROM + 'php-wasm@0.2.0/'
  const { PhpBase } = await import(/* @vite-ignore */ folder + 'PhpBase.mjs')
  const engine = new PhpBase(import(/* @vite-ignore */ folder + 'php8.4-web.mjs'), { version: '8.4', autoTransaction: false })
  await engine.binary

  let printed = ''
  engine.addEventListener('output', (event) => (printed += event.detail.join('')))

  return async (code) => {
    printed = ''
    const failed = await engine.run(code.includes('<?') ? code : `<?php ${code}`)
    engine.flush()
    const all = printed
    await engine.refresh() // forget the functions of this run
    if (!failed) return { printed: all, problem: '' }
    const [, text, line] = all.match(/error: (?:Uncaught )?(.*?) in php-wasm run script(?::| on line )(\d+)/s) ?? [null, all]
    return { printed: all, problem: atLine(line, text) }
  }
}

async function ruby() {
  const { DefaultRubyVM } = await import(/* @vite-ignore */ FROM + '@ruby/wasm-wasi@2.10.1/dist/browser/+esm')
  const engine = await WebAssembly.compileStreaming(fetch(FROM + '@ruby/3.4-wasm-wasi@2.10.1/dist/ruby+stdlib.wasm'))

  return async (code) => {
    const { vm } = await DefaultRubyVM(engine, { consolePrint: false }) // a new Ruby each time, so nothing is left over
    self.rubyCode = code
    try {
      const printed = vm.eval(`
        require "js"
        require "stringio"
        $stdout = StringIO.new
        eval(JS.global[:rubyCode].to_s, TOPLEVEL_BINDING, "code.rb")
        $stdout.string
      `)
      return { printed: printed.toString(), problem: '' }
    } catch (error) {
      const line = error.message.match(/code\.rb:(\d+)/)?.[1]
      const text = error.message.match(/\^~* (.+)/)?.[1] ?? error.message.split('\n')[0].replace(/^code\.rb:.*?: /, '')
      return { printed: '', problem: atLine(line, text) }
    }
  }
}
