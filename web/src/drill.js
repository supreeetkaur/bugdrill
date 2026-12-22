// One drill: break a copy, remember it, check the fix.
import { api, currentUser } from './api'
import { languageOf } from './names'
import { isTest } from './projects'
import { askPython } from './python'

export const KIND_NAMES = {
  boundary: 'Edge of a limit',
  wrong_side: 'Points the wrong way',
  logic: 'And / or mixed up',
  negation: 'Opposite check',
  arithmetic: 'Wrong sum',
  off_by_one: 'One too many',
  lost_total: 'Total not kept',
  early_return: 'Stops too early',
  wrong_builtin: 'Wrong function',
  wrong_method: 'Add / remove mixed up',
  wrong_join: 'Wrong join',
  wrong_order: 'Sorted the wrong way',
  no_await: 'Does not wait',
  no_return: 'Does not stop',
  lost_items: 'Old things lost',
}

export function onlyCode(files) {
  return Object.fromEntries(Object.entries(files).filter(([path]) => languageOf(path)))
}

// `problem` is one from the list. Without it, we break something random in the project.
export async function startDrill(project, problem) {
  let files = project.files
  // Code without tests has to run once, so we know what it prints when it works.
  if (!problem || !Object.keys(files).some(isTest)) {
    const ready = await askPython({ do: 'prepare', files }, project.pasted ? 10 : 90)
    if (!ready.result.ok) {
      const start = project.pasted ? '' : 'The tests have to pass before anything is broken.\n\n'
      throw new Error(start + ready.result.output.slice(-1500))
    }
    files = ready.files
  }

  const seconds = project.pasted && !('code.java' in files) ? 10 : 45 // Java is slower
  const broken = await breakIt(files, problem?.test ?? '', seconds)
  if (!broken) throw new Error('I could not find a line to break. Use longer code, and print or test more of it.')

  const drill = {
    ...broken,
    problem: problem?.id,
    title: problem?.title ?? 'One line is broken',
    complaint: project.pasted ? 'We changed one line of your code. It does not print the same any more.' : broken.complaint,
    project: project.name,
    about: project.about,
    pasted: project.pasted,
    original: files,
    files: broken.broken, // what is in the editor now
    last: null, // what happened when you pressed Run
    typed: false, // after seeing the answer, did you type it yourself?
    hintsUsed: 0,
    startedAt: Date.now(),
    status: 'open',
  }
  if (currentUser()) {
    const saved = await api.startDrill(drill.project.slice(0, 100), drill.kind, drill.complaint)
    drill.id = saved.id
  }
  return drill
}

async function breakIt(files, wanted, seconds) {
  // Some bugs make a loop that never ends. Then the first try is stopped, and the next picks other bugs.
  for (let i = 0; i < 3; i++) {
    try {
      return await askPython({ do: 'break', files, wanted }, seconds)
    } catch (error) {
      if (i === 2) throw error
    }
  }
}

export function checkFix(drill) {
  // Put the original tests back, so they decide and nothing else.
  const files = { ...drill.files }
  for (const path of Object.keys(drill.original)) {
    if (isTest(path)) files[path] = drill.original[path]
  }
  return askPython({ do: 'test', files }, 10)
}

export function changedLines(drill) {
  const broken = drill.broken[drill.path].split('\n')
  const working = drill.original[drill.path].split('\n')
  let start = 0
  while (broken[start] === working[start]) start++
  let end = 1
  while (broken.at(-end) === working.at(-end)) end++
  return {
    line: start,
    broken: broken.slice(start, broken.length - end + 1),
    working: working.slice(start, working.length - end + 1),
  }
}

export function formatTime(seconds) {
  return seconds < 60 ? `${seconds} s` : `${Math.floor(seconds / 60)} min ${seconds % 60} s`
}

// ---------- words for the checks ----------

// test_fee_stops_at_200 becomes "fee stops at 200"
export const readable = (name) => name.replace(/^test_/, '').replaceAll('_', ' ')

const PAIRS = [/^assert (.+) == (.+)$/, /^expected (.+) to (?:be|equal) (.+)$/, /^Got (.+)\. It should be (.+)\.$/]

// "assert 120 == 330" becomes ["120", "330"]: what came out, and what should come out.
export function gotAndWanted(message) {
  const dates = message.replace(/datetime\.date\((\d+), (\d+), (\d+)\)/g, '$1-$2-$3')
  const found = PAIRS.map((pair) => dates.match(pair)).find(Boolean)
  return found && [found[1], found[2]]
}

// "Total: 5" and "Total: 7" both start with "Total". Say it once, above the two boxes.
export function sayOnce(check) {
  const pair = gotAndWanted(check.message)
  const label = pair?.[0].match(/^.+?[:?] /)?.[0]
  if (!label || !pair[1].startsWith(label)) return { title: readable(check.name), pair: pair && onlyDifferent(pair) }
  return { title: label.replace(/: $/, ''), pair: onlyDifferent(pair.map((text) => text.slice(label.length))) }
}

// A whole page is a lot to read. Keep the part that is different, and two words around it.
export function onlyDifferent(pair) {
  if (Math.max(...pair.map((text) => text.length)) < 60) return pair
  const [got, wanted] = pair.map((text) => text.split(' '))
  const most = Math.min(got.length, wanted.length)
  let start = 0
  while (start < most && got[start] === wanted[start]) start++
  let end = 0
  while (end < most - start && got.at(-1 - end) === wanted.at(-1 - end)) end++
  start = Math.max(start - 2, 0)
  end = Math.max(end - 2, 0)
  return [got, wanted].map((words) => {
    const middle = words.slice(start, words.length - end).join(' ')
    return `${start ? '… ' : ''}${middle}${end ? ' …' : ''}`
  })
}

export function plain(message) {
  const pair = gotAndWanted(message)
  if (pair) return `Got ${pair[0]}. It should be ${pair[1]}.`
  if (message.startsWith('assert not True')) return 'It says yes. It should say no.'
  if (message.startsWith('assert False')) return 'It says no. It should say yes.'
  if (/DID NOT RAISE|to throw/.test(message)) return 'This should be refused, but it is accepted.'
  return message
}

// The code does not run at all. Find the line and the reason in the long output.
export function whyItStopped(output) {
  const line = output.match(/^Line (\d+)/m) ?? [...output.matchAll(/line (\d+)|\((\d+):\d+\)|\.py:(\d+): in/g)].at(-1)
  const reason = output.match(/(?:\w+Error|Error transforming [^:]+): (.+?)(?: \(\d+:\d+\))?$/m)
  if (!line || !reason) return output.trim().split('\n').slice(-6).join('\n')
  return `Line ${line[1] ?? line[2] ?? line[3]}: ${reason[1]}.`
}

// Did you change the broken line, or a line that was fine?
export function whatYouChanged({ files, broken, path, hints }) {
  if (Object.keys(files).every((name) => files[name] === broken[name])) {
    return 'You have not changed anything yet. Click in the code and type.'
  }
  const line = broken[path].split('\n')[hints.at(-1).first]
  const count = (text) => text.split('\n').filter((other) => other === line).length
  return count(files[path]) < count(broken[path])
    ? 'You are changing the right line, but it is not right yet.'
    : 'The line you changed was fine before. The mistake is in a different line.'
}

// ---------- guests ----------
// Without an account, this browser remembers which problems you did.

export const doneAsGuest = () => JSON.parse(localStorage.getItem('done')) ?? {}

export function rememberAsGuest(complaint, status) {
  localStorage.setItem('done', JSON.stringify({ ...doneAsGuest(), [complaint]: status }))
}
