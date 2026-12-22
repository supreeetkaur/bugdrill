// Runs code in the background, so slow code can never freeze the page.
import browser from '../../bugdrill/browser.py?raw'
import engine from '../../bugdrill/engine.py?raw'
import { loadLanguage, runLanguage } from './languages'
import { languageOf } from './names'
import { runJavaScript } from './runjs'

const PYODIDE = 'https://cdn.jsdelivr.net/pyodide/v314.0.8/full/'

// browser.py calls this one for JavaScript, TypeScript, React and Node.
self.runJavaScript = async (files) => JSON.stringify(await runJavaScript(JSON.parse(files)))
// And this one for Go, Java, PHP and Ruby.
self.runLanguage = async (language, code) => JSON.stringify(await runLanguage(language, code))

async function start() {
  const { loadPyodide } = await import(/* @vite-ignore */ PYODIDE + 'pyodide.mjs')
  const python = await loadPyodide({ indexURL: PYODIDE })
  await python.loadPackage('pytest')
  python.FS.writeFile('engine.py', engine)
  python.runPython(browser)
  return python
}

const python = start()
python.then(
  () => postMessage({ ready: true }),
  () => postMessage({ failed: true }),
)

onmessage = async ({ data }) => {
  try {
    const py = await python
    if (data.do === 'load') {
      // The code may use a library such as numpy. Load the ones Pyodide knows.
      const code = Object.entries(data.files).filter(([path]) => path.endsWith('.py'))
      await py.loadPackagesFromImports(code.map(([, text]) => text).join('\n')).catch(() => {})
      await Promise.all(Object.keys(data.files).map((path) => loadLanguage(languageOf(path))))
      return postMessage({ answer: true })
    }
    const answer = await py.globals.get('handle')(JSON.stringify(data))
    postMessage({ answer: JSON.parse(answer) })
  } catch (error) {
    postMessage({ error: error.message })
  }
}
